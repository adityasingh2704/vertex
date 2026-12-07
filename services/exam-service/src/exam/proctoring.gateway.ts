import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';
import { Injectable, Logger } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { generateId } from '@xe-recruiters/shared-utils';

const PROCTOR_ROLES = ['PROCTOR', 'TEACHER', 'TENANT_ADMIN', 'PLATFORM_ADMIN'];

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
@Injectable()
export class ProctoringGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ProctoringGateway.name);
  private readonly assignmentCache = new Map<string, { id: string; examId: string; candidateId?: string; examTitle?: string; trustScore?: number; startedAt?: string | null; expiresAt: number }>();
  private readonly activeCandidateSockets = new Map<string, Set<string>>();
  private readonly socketAssignmentMap = new Map<string, string>();

  constructor(private readonly prisma: PrismaService) { }

  private async resolveAssignmentMeta(assignmentId: string, examId?: string): Promise<{ id: string; examId: string; candidateId?: string; examTitle?: string; trustScore?: number; startedAt?: string | null } | null> {
    const cacheKey = `${assignmentId}:${examId || ''}`;
    const cached = this.assignmentCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        id: cached.id,
        examId: cached.examId,
        candidateId: cached.candidateId,
        examTitle: cached.examTitle,
        trustScore: cached.trustScore,
        startedAt: cached.startedAt,
      };
    }

    let assignment: any = null;
    if (assignmentId && assignmentId.length === 24) {
      try {
        assignment = await this.prisma.examAssignment.findUnique({
          where: { id: assignmentId },
          select: { id: true, examId: true, candidateId: true, trustScore: true, startedAt: true, exam: { select: { title: true } } },
        });
      } catch (e) { }
    }

    if (!assignment && (examId || assignmentId)) {
      try {
        assignment = await this.prisma.examAssignment.findFirst({
          where: { examId: examId || assignmentId },
          select: { id: true, examId: true, candidateId: true, trustScore: true, startedAt: true, exam: { select: { title: true } } },
        });
      } catch (e) { }
    }

    if (assignment) {
      const meta = {
        id: assignment.id,
        examId: assignment.examId,
        candidateId: assignment.candidateId,
        examTitle: assignment.exam?.title,
        trustScore: assignment.trustScore,
        startedAt: assignment.startedAt ? new Date(assignment.startedAt).toISOString() : null,
      };
      this.assignmentCache.set(cacheKey, { ...meta, expiresAt: Date.now() + 30_000 });
      return meta;
    }
    return null;
  }

  handleConnection(client: Socket) {
    const rawToken =
      (client.handshake.auth?.token as string | undefined) ||
      (typeof client.handshake.headers?.authorization === 'string'
        ? client.handshake.headers.authorization.split(' ')[1]
        : undefined);
    if (rawToken) {
      try {
        client.data.user = jwt.verify(
          rawToken,
          process.env.JWT_SECRET || 'xe-recruiters-jwt-secret-change-in-production-2024',
        );
      } catch {
        this.logger.warn(`Invalid socket auth token from ${client.id}`);
      }
    }
    this.logger.log(`Client connected: ${client.id}`);
  }

  async handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
    const assignmentId = this.socketAssignmentMap.get(client.id);
    if (assignmentId) {
      this.socketAssignmentMap.delete(client.id);
      const sockets = this.activeCandidateSockets.get(assignmentId);
      if (sockets) {
        sockets.delete(client.id);
        if (sockets.size === 0) {
          this.activeCandidateSockets.delete(assignmentId);
          this.server.to('proctor-console').emit('candidate-status-changed', {
            assignmentId,
            sessionStatus: 'DISCONNECTED',
            isConnected: false,
          });
          if (assignmentId.length === 24) {
            try {
              await this.prisma.examAssignment.updateMany({
                where: {
                  id: assignmentId,
                  status: 'IN_PROGRESS',
                  sessionStatus: { notIn: ['TERMINATED', 'SUBMITTED'] },
                },
                data: { sessionStatus: 'DISCONNECTED' },
              });
            } catch (e) { }
          }
        }
      }
    }
  }

  @SubscribeMessage('join-room')
  async handleJoinRoom(
    @MessageBody() data: { assignmentId: string; role: string },
    @ConnectedSocket() client: Socket,
  ) {
    const { assignmentId, role } = data;
    if (!assignmentId) return { event: 'error', data: 'Missing assignmentId' };

    if (role === 'proctor') {
      const userRole = client.data?.user?.role;
      if (!userRole || !PROCTOR_ROLES.includes(userRole)) {
        this.logger.warn(`Unauthorized proctor-console join attempt from ${client.id} (role=${userRole || 'none'})`);
        return { event: 'error', data: 'Forbidden: Proctor role required' };
      }
      await client.join('proctor-console');
      this.logger.log(`Socket ${client.id} joined proctor-console`);
      client.emit('active-candidates-sync', {
        activeAssignmentIds: Array.from(this.activeCandidateSockets.keys()),
      });
      return { event: 'joined', data: { assignmentId, role } };
    }

    await client.join(assignmentId);
    this.logger.log(`Socket ${client.id} joined room ${assignmentId} as ${role}`);

    if (role === 'candidate') {
      const resolved = await this.resolveAssignmentMeta(assignmentId);
      const trackedId = resolved ? resolved.id : assignmentId;
      this.socketAssignmentMap.set(client.id, trackedId);
      if (!this.activeCandidateSockets.has(trackedId)) {
        this.activeCandidateSockets.set(trackedId, new Set());
      }
      this.activeCandidateSockets.get(trackedId)!.add(client.id);
      this.server.to('proctor-console').emit('candidate-status-changed', {
        assignmentId: trackedId,
        sessionStatus: 'ACTIVE',
        isConnected: true,
      });
    }

    if (role === 'candidate' && assignmentId.length === 24) {
      try {
        await this.prisma.examAssignment.updateMany({
          where: {
            id: assignmentId,
            status: { not: 'SUBMITTED' },
            sessionStatus: { not: 'TERMINATED' },
          },
          data: {
            sessionStatus: 'ACTIVE',
            status: 'IN_PROGRESS',
          },
        });
      } catch (e) { }
    }

    let assignment = null;
    if (assignmentId && assignmentId.length === 24) {
      try {
        assignment = await this.prisma.examAssignment.findUnique({
          where: { id: assignmentId },
        });
      } catch (e) { }
    }
    if (!assignment) {
      try {
        assignment = await this.prisma.examAssignment.findFirst({
          where: { examId: assignmentId },
        });
      } catch (e) { }
    }

    if (assignment) {
      await client.join(`exam-${assignment.examId}`);
      this.logger.log(`Socket ${client.id} joined exam room exam-${assignment.examId}`);
    }

    return { event: 'joined', data: { assignmentId, role } };
  }

  @SubscribeMessage('report-incident')
  async handleReportIncident(
    @MessageBody()
    data: {
      assignmentId: string;
      examId?: string;
      candidateName?: string;
      flagType: string;
      severity: string;
      confidenceScore: number;
      screenshot?: string;
    },
  ) {
    const { assignmentId, examId, candidateName, flagType, severity, confidenceScore, screenshot } = data;
    if (!assignmentId) return { success: false, error: 'Missing assignmentId' };

    let assignment = null;

    // 1. Try finding assignment by ID if valid 24-char ObjectId
    if (assignmentId && assignmentId.length === 24) {
      try {
        assignment = await this.prisma.examAssignment.findUnique({
          where: { id: assignmentId },
          include: { exam: true },
        });
      } catch (e) { }
    }

    // 2. Try finding assignment by examId / candidateId
    if (!assignment && (examId || assignmentId)) {
      const searchExamId = examId || assignmentId;
      try {
        assignment = await this.prisma.examAssignment.findFirst({
          where: {
            OR: [
              { examId: searchExamId },
              { candidateId: assignmentId },
            ],
          },
          include: { exam: true },
        });
      } catch (e) { }
    }

    // 3. Fallback: resolve target Exam and auto-create assignment record if missing
    if (!assignment) {
      const targetExamId = examId || (assignmentId.length === 24 ? assignmentId : undefined);
      let targetExam = null;
      if (targetExamId) {
        try {
          targetExam = await this.prisma.exam.findUnique({ where: { id: targetExamId } });
        } catch (e) { }
      }
      if (!targetExam) {
        try {
          targetExam = await this.prisma.exam.findFirst();
        } catch (e) { }
      }

      if (targetExam) {
        try {
          assignment = await this.prisma.examAssignment.create({
            data: {
              id: (assignmentId && assignmentId.length === 24) ? assignmentId : generateId(),
              examId: targetExam.id,
              candidateId: 'candidate_id',
              tenantId: targetExam.tenantId,
              status: 'IN_PROGRESS',
              sessionStatus: 'ACTIVE',
              attemptsUsed: 1,
              totalMarks: targetExam.totalMarks || 100,
              assignedAt: new Date(),
            },
            include: { exam: true },
          });
        } catch (e) {
          try {
            assignment = await this.prisma.examAssignment.findFirst({ include: { exam: true } });
          } catch (err) { }
        }
      }
    }

    if (assignment && (assignment.sessionStatus === 'TERMINATED' || assignment.status === 'SUBMITTED')) {
      return { success: false, error: 'Session already ended' };
    }

    if (assignment?.exam?.proctoringMode === 'NO_PROCTORING') {
      return { success: true, ignored: true };
    }

    const realAssignmentId = assignment ? assignment.id : assignmentId;
    const realExamId = assignment ? assignment.examId : (examId || assignmentId);
    const currentTrustScore = assignment ? assignment.trustScore : 100;

    // Save incident to DB
    let incident = null;
    try {
      incident = await this.prisma.incident.create({
        data: {
          assignmentId: realAssignmentId,
          flagType,
          severity,
          confidenceScore,
          screenshot,
          reviewerDecision: 'PENDING',
        },
      });
    } catch (e) {
      incident = { id: `inc_${Date.now()}`, timestamp: new Date() };
    }

    // Decrease trust score deterministically based on candidate action (flagType) & severity
    const ACTION_PENALTIES: Record<string, number> = {
      RIGHT_CLICK_ATTEMPT: 5,
      WINDOW_FOCUS_LOST: 10,
      KEYBOARD_BYPASS_ATTEMPT: 10,
      FACE_ABSENCE: 10,
      TAB_SWITCH: 15,
      CLIPBOARD_ACCESS: 15,
      FULLSCREEN_EXIT: 15,
      PRINTSCREEN_ATTEMPT: 20,
      IMPLAUSIBLE_TYPING_SPEED: 20,
      CAMERA_DISCONNECTED: 20,
      CAMERA_UNAVAILABLE: 20,
      CAMERA_COVERED: 20,
      DEVTOOLS_OPENED: 25,
      MULTIPLE_FACES: 25,
    };
    let decrement = ACTION_PENALTIES[flagType];
    if (decrement === undefined) {
      decrement = severity === 'HIGH' ? 25 : severity === 'MEDIUM' ? 15 : 5;
    }

    const newTrustScore = Math.max(0, currentTrustScore - decrement);
    const warningLimit = assignment?.exam?.sensitivityWarningLimit ?? 50;
    const terminationLimit = assignment?.exam?.sensitivityTerminationLimit ?? 30;
    const shouldAutoTerminate = Boolean(assignment?.exam?.autoTerminateOnTrustLimit) && newTrustScore <= terminationLimit;

    if (assignment) {
      try {
        const nextStatus = shouldAutoTerminate
          ? 'TERMINATED'
          : newTrustScore < terminationLimit
            ? 'FLAGGED'
            : newTrustScore < warningLimit
              ? 'WARNED'
              : assignment.sessionStatus;

        await this.prisma.examAssignment.update({
          where: { id: assignment.id },
          data: {
            trustScore: newTrustScore,
            sessionStatus: nextStatus,
            ...(shouldAutoTerminate
              ? {
                status: 'SUBMITTED',
                submittedAt: new Date(),
                terminationReason: `Auto-terminated: Trust score dropped to ${newTrustScore}%`,
              }
              : {}),
          },
        });
      } catch (e) { }
    }

    const payload = {
      incidentId: incident?.id || `inc_${Date.now()}`,
      assignmentId: realAssignmentId,
      originalAssignmentId: assignmentId,
      examId: realExamId,
      candidateName: candidateName || 'Candidate',
      flagType,
      severity,
      confidenceScore,
      screenshot,
      timestamp: incident?.timestamp ? new Date(incident.timestamp).toISOString() : new Date().toISOString(),
      trustScore: newTrustScore,
      autoTerminated: shouldAutoTerminate,
      candidateId: assignment?.candidateId || 'candidate_id',
    };

    // Broadcast update and alert proctor console
    this.server.to(`exam-${realExamId}`).emit('incident-flagged', payload);
    this.server.to(realAssignmentId).emit('incident-flagged', payload);
    this.server.to(assignmentId).emit('incident-flagged', payload);
    this.server.to('proctor-console').emit('incident-flagged', payload);

    this.server.to(realAssignmentId).emit('trust-score-updated', { trustScore: newTrustScore, assignmentId: realAssignmentId });
    this.server.to(assignmentId).emit('trust-score-updated', { trustScore: newTrustScore, assignmentId: realAssignmentId });

    // Send AI alert message to Proctor Dashboard
    const proctorAlertPayload = {
      assignmentId: realAssignmentId,
      candidateName: candidateName || 'Candidate',
      candidateId: assignment?.candidateId || 'candidate_id',
      examId: realExamId,
      examTitle: assignment?.exam?.title || 'Proctored Exam',
      flagType,
      severity,
      trustScore: newTrustScore,
      message: `🚨 AI Proctor Alert: ${candidateName || 'Candidate'} flagged for suspicious activity (${flagType}). Trust score: ${newTrustScore}%.`,
      timestamp: new Date().toISOString(),
    };
    this.server.to(`exam-${realExamId}`).emit('ai-proctor-alert', proctorAlertPayload);
    this.server.to(realAssignmentId).emit('ai-proctor-alert', proctorAlertPayload);
    this.server.to('proctor-console').emit('ai-proctor-alert', proctorAlertPayload);

    this.logger.log(`Incident reported for assignment ${realAssignmentId}: ${flagType} (${severity})`);

    if (shouldAutoTerminate) {
      const termPayload = {
        reason: `Trust score dropped below ${terminationLimit}% (${flagType})`,
        timestamp: new Date().toISOString(),
        manual: false,
        assignmentId: realAssignmentId,
      };
      this.server.to(realAssignmentId).emit('force-terminate', termPayload);
      this.server.to(assignmentId).emit('force-terminate', termPayload);
    } else if (newTrustScore <= warningLimit) {
      // Send gentle non-terminating warning to candidate to stay focused
      this.server.to(realAssignmentId).emit('receive-warning', {
        assignmentId: realAssignmentId,
        message: `Security Notice: AI proctor flagged suspicious activity (${flagType}). Please stay focused on your assessment.`,
      });
    }

    return { success: true, trustScore: newTrustScore };
  }

  @SubscribeMessage('candidate-video-frame')
  async handleCandidateVideoFrame(
    @MessageBody() data: { assignmentId: string; screenshot: string; candidateName?: string; examId?: string },
  ) {
    const { assignmentId, screenshot, candidateName, examId } = data;
    if (!assignmentId || !screenshot) return { success: false };

    const assignment = await this.resolveAssignmentMeta(assignmentId, examId);

    const payload = {
      assignmentId: assignment ? assignment.id : assignmentId,
      candidateId: assignment?.candidateId,
      candidateName: candidateName || 'Candidate',
      examId: assignment ? assignment.examId : examId,
      examTitle: assignment?.examTitle,
      trustScore: assignment?.trustScore,
      startedAt: assignment?.startedAt,
      screenshot,
      timestamp: new Date().toISOString(),
    };

    if (assignment) {
      this.server.to(`exam-${assignment.examId}`).emit('candidate-video-frame', payload);
      this.server.to(assignment.id).emit('candidate-video-frame', payload);
    }
    this.server.to(assignmentId).emit('candidate-video-frame', payload);
    this.server.to('proctor-console').emit('candidate-video-frame', payload);

    return { success: true };
  }

  @SubscribeMessage('candidate-screen-frame')
  async handleCandidateScreenFrame(
    @MessageBody() data: { assignmentId: string; screenScreenshot: string; candidateName?: string; examId?: string },
  ) {
    const { assignmentId, screenScreenshot, candidateName, examId } = data;
    if (!assignmentId || !screenScreenshot) return { success: false };

    const assignment = await this.resolveAssignmentMeta(assignmentId, examId);

    const payload = {
      assignmentId: assignment ? assignment.id : assignmentId,
      candidateName: candidateName || 'Candidate',
      examId: assignment ? assignment.examId : examId,
      screenScreenshot,
      timestamp: new Date().toISOString(),
    };

    if (assignment) {
      this.server.to(`exam-${assignment.examId}`).emit('candidate-screen-frame', payload);
      this.server.to(assignment.id).emit('candidate-screen-frame', payload);
    }
    this.server.to(assignmentId).emit('candidate-screen-frame', payload);
    this.server.to('proctor-console').emit('candidate-screen-frame', payload);

    return { success: true };
  }

  @SubscribeMessage('candidate-progress')
  async handleCandidateProgress(
    @MessageBody() data: { assignmentId: string; questionsAnswered: number; totalQuestions: number },
  ) {
    const { assignmentId, questionsAnswered, totalQuestions } = data;
    if (!assignmentId) return { success: false };

    let assignment = null;
    if (assignmentId.length === 24) {
      try {
        assignment = await this.prisma.examAssignment.findUnique({
          where: { id: assignmentId },
        });
      } catch (e) { }
    }

    if (assignment) {
      const payload = {
        assignmentId,
        questionsAnswered,
        totalQuestions,
      };
      this.server.to(`exam-${assignment.examId}`).emit('candidate-progress', payload);
      this.server.to('proctor-console').emit('candidate-progress', payload);
    }

    return { success: true };
  }

  @SubscribeMessage('send-warning')
  async handleSendWarning(
    @MessageBody() data: { assignmentId: string; message: string },
    @ConnectedSocket() client: Socket,
  ) {
    const userRole = client.data?.user?.role;
    if (!userRole || !PROCTOR_ROLES.includes(userRole)) {
      return { success: false, error: 'Forbidden: Proctor role required' };
    }
    const { assignmentId, message } = data;

    let assignment = null;
    if (assignmentId && assignmentId.length === 24) {
      try {
        assignment = await this.prisma.examAssignment.findUnique({ where: { id: assignmentId } });
      } catch (e) { }
    }
    if (!assignment && assignmentId) {
      try {
        assignment = await this.prisma.examAssignment.findFirst({
          where: {
            OR: [
              { examId: assignmentId },
              { candidateId: assignmentId },
            ],
          },
        });
      } catch (e) { }
    }

    const targetId = assignment ? assignment.id : assignmentId;
    const examId = assignment ? assignment.examId : null;
    const candidateId = assignment ? assignment.candidateId : null;
    const payload = { message, timestamp: new Date().toISOString(), manual: true, assignmentId: targetId };

    // Emit warning to target assignment room, exam room, candidate room, and original assignment ID
    this.server.to(targetId).emit('receive-warning', payload);
    if (assignmentId && assignmentId !== targetId) {
      this.server.to(assignmentId).emit('receive-warning', payload);
    }
    if (examId) {
      this.server.to(examId).emit('receive-warning', payload);
      this.server.to(`exam-${examId}`).emit('receive-warning', payload);
    }
    if (candidateId) {
      this.server.to(candidateId).emit('receive-warning', payload);
    }

    this.logger.log(`Proctor warning sent to candidate ${targetId}: ${message}`);
    return { success: true };
  }

  @SubscribeMessage('terminate-candidate')
  async handleTerminateCandidate(
    @MessageBody() data: { assignmentId: string; reason: string },
    @ConnectedSocket() client: Socket,
  ) {
    const userRole = client.data?.user?.role;
    if (!userRole || !PROCTOR_ROLES.includes(userRole)) {
      return { success: false, error: 'Forbidden: Proctor role required' };
    }
    const { assignmentId, reason } = data;

    let assignment = null;
    if (assignmentId && assignmentId.length === 24) {
      try {
        assignment = await this.prisma.examAssignment.findUnique({
          where: { id: assignmentId },
          include: { exam: true },
        });
      } catch (e) { }
    }
    if (!assignment && assignmentId) {
      try {
        assignment = await this.prisma.examAssignment.findFirst({
          where: {
            OR: [
              { examId: assignmentId },
              { candidateId: assignmentId },
            ],
          },
          include: { exam: true },
        });
      } catch (e) { }
    }

    // Update DB if assignment was found
    if (assignment) {
      try {
        const maxAttempts = assignment.exam?.maxAttempts || 1;
        await this.prisma.examAssignment.update({
          where: { id: assignment.id },
          data: {
            status: 'SUBMITTED',
            sessionStatus: 'TERMINATED',
            submittedAt: new Date(),
            terminationReason: reason,
            attemptsUsed: Math.max(assignment.attemptsUsed || 1, maxAttempts),
          },
        });
      } catch (e) { }
    }

    const targetId = assignment ? assignment.id : assignmentId;
    const examId = assignment ? assignment.examId : null;
    const candidateId = assignment ? assignment.candidateId : null;
    const payload = { reason, timestamp: new Date().toISOString(), manual: true, assignmentId: targetId };

    // Broadcast force-terminate to all possible rooms the target candidate socket joined
    this.server.to(targetId).emit('force-terminate', payload);
    if (assignmentId && assignmentId !== targetId) {
      this.server.to(assignmentId).emit('force-terminate', payload);
    }
    if (examId) {
      this.server.to(examId).emit('force-terminate', payload);
      this.server.to(`exam-${examId}`).emit('force-terminate', payload);
    }
    if (candidateId) {
      this.server.to(candidateId).emit('force-terminate', payload);
    }

    this.logger.log(`Proctor manual termination sent to candidate ${targetId}`);
    return { success: true };
  }
}

