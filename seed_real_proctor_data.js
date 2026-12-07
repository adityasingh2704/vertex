const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const dns = require('dns');
try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch (e) {}

const { PrismaClient: UserClient } = require('./services/user-service/node_modules/@prisma/client/user');
const { PrismaClient: ExamClient } = require('./services/exam-service/node_modules/@prisma/client/exam');
const { PrismaClient: TenantClient } = require('./services/tenant-service/node_modules/@prisma/client/tenant');
const bcrypt = require('bcryptjs');

function generateCandidateWebcamFrame(name, status, trustScore, flagType = null) {
  const isWarned = status === 'WARNED';
  const isFlagged = status === 'FLAGGED';
  const boxColor = isFlagged ? '#ef4444' : isWarned ? '#f59e0b' : '#10b981';
  const labelText = isFlagged ? (flagType || 'MOBILE_PHONE_DETECTED') : isWarned ? (flagType || 'GAZE_DEV_DETECTED') : 'FACE_VERIFIED: 99.6%';
  const initial = (name || 'C')[0].toUpperCase();
  const timeStr = new Date().toLocaleTimeString();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
    <defs>
      <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0b1120"/>
        <stop offset="100%" stop-color="#020617"/>
      </linearGradient>
      <linearGradient id="avatarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#475569"/>
        <stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
      <linearGradient id="faceGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#94a3b8"/>
      </linearGradient>
    </defs>
    <!-- Background -->
    <rect width="320" height="240" fill="url(#bgGrad)"/>
    <!-- Subtle Camera Sensor Noise Grid -->
    <g opacity="0.08" stroke="#ffffff" stroke-width="0.5">
      <line x1="0" y1="40" x2="320" y2="40"/>
      <line x1="0" y1="80" x2="320" y2="80"/>
      <line x1="0" y1="120" x2="320" y2="120"/>
      <line x1="0" y1="160" x2="320" y2="160"/>
      <line x1="0" y1="200" x2="320" y2="200"/>
      <line x1="64" y1="0" x2="64" y2="240"/>
      <line x1="128" y1="0" x2="128" y2="240"/>
      <line x1="192" y1="0" x2="192" y2="240"/>
      <line x1="256" y1="0" x2="256" y2="240"/>
    </g>

    <!-- Candidate Shoulders & Torso -->
    <ellipse cx="160" cy="235" rx="85" ry="55" fill="url(#avatarGrad)"/>
    <path d="M 125 180 L 160 205 L 195 180 Z" fill="#334155" opacity="0.6"/>

    <!-- Head & Neck -->
    <rect x="150" y="145" width="20" height="30" rx="4" fill="#94a3b8" opacity="0.8"/>
    <ellipse cx="160" cy="110" rx="42" ry="50" fill="url(#faceGrad)"/>

    <!-- Hair Silhouette -->
    <path d="M 115 105 C 115 60, 205 60, 205 105 C 190 75, 130 75, 115 105 Z" fill="#1e293b"/>

    <!-- Stylized Eyes / Glasses -->
    <circle cx="145" cy="108" r="4" fill="#1e293b"/>
    <circle cx="175" cy="108" r="4" fill="#1e293b"/>
    <path d="M 148 128 Q 160 134 172 128" stroke="#1e293b" stroke-width="2" fill="none" stroke-linecap="round"/>

    <!-- Candidate Initial Overlay Badge -->
    <circle cx="160" cy="85" r="14" fill="#0f172a" opacity="0.6"/>
    <text x="160" y="90" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="12" font-weight="bold" fill="#ffffff" text-anchor="middle">${initial}</text>

    <!-- AI Facial Landmark Target Bounding Box -->
    <g stroke="${boxColor}" stroke-width="1.5" fill="none">
      <rect x="105" y="48" width="110" height="125" rx="4" stroke-dasharray="8 4"/>
      <!-- Corner Accents -->
      <path d="M 105 60 L 105 48 L 117 48" stroke-width="3"/>
      <path d="M 215 60 L 215 48 L 203 48" stroke-width="3"/>
      <path d="M 105 161 L 105 173 L 117 173" stroke-width="3"/>
      <path d="M 215 161 L 215 173 L 203 173" stroke-width="3"/>
      <!-- Landmark Points -->
      <circle cx="145" cy="108" r="2" fill="${boxColor}"/>
      <circle cx="175" cy="108" r="2" fill="${boxColor}"/>
      <circle cx="160" cy="118" r="1.5" fill="${boxColor}"/>
    </g>

    <!-- AI Bounding Box Tag -->
    <rect x="105" y="32" width="110" height="16" rx="3" fill="${boxColor}"/>
    <text x="160" y="43" font-family="'JetBrains Mono', monospace" font-size="8" font-weight="bold" fill="#ffffff" text-anchor="middle">${labelText}</text>

    <!-- Live Stream Status Header -->
    <rect x="10" y="10" width="85" height="18" rx="4" fill="#000000" opacity="0.7"/>
    <circle cx="18" cy="19" r="4" fill="#ef4444"/>
    <text x="27" y="22" font-family="'JetBrains Mono', monospace" font-size="9" font-weight="bold" fill="#ffffff">LIVE 30FPS</text>

    <!-- Trust Score Tag -->
    <rect x="235" y="10" width="75" height="18" rx="4" fill="${boxColor}" opacity="0.9"/>
    <text x="272" y="22" font-family="'JetBrains Mono', monospace" font-size="9" font-weight="bold" fill="#ffffff" text-anchor="middle">TRUST: ${trustScore}%</text>

    <!-- Bottom Candidate Overlay Bar -->
    <rect x="0" y="208" width="320" height="32" fill="#000000" opacity="0.8"/>
    <text x="12" y="224" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="11" font-weight="bold" fill="#ffffff">${name}</text>
    <text x="12" y="235" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="8" fill="#94a3b8">Active Proctored Session</text>
    <text x="308" y="228" font-family="'JetBrains Mono', monospace" font-size="9" fill="#38bdf8" text-anchor="end">${timeStr}</text>
  </svg>`;

  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

async function seedRealData() {
  const tenantClient = new TenantClient();
  const userClient = new UserClient();
  const examClient = new ExamClient();

  try {
    console.log('🚀 Synchronizing all MongoDB Tenant IDs, Exams, and Real Live Proctoring Data...');

    // 1. Tenant
    const tenant = await tenantClient.tenant.upsert({
      where: { slug: 'acme' },
      update: { status: 'ACTIVE' },
      create: {
        name: 'Acme University',
        slug: 'acme',
        status: 'ACTIVE',
        plan: 'enterprise',
        maxSeats: 500,
      },
    });
    console.log('✅ Target Tenant ID:', tenant.id, `(${tenant.slug})`);

    // 2. Clean up conflicting user accounts across old tenant IDs
    const passwordHash = bcrypt.hashSync('Admin@123', 10);
    const usersToSeed = [
      { email: 'admin@acme.edu', role: 'PLATFORM_ADMIN', firstName: 'Platform', lastName: 'Admin' },
      { email: 'tenantadmin@acme.edu', role: 'TENANT_ADMIN', firstName: 'Tenant', lastName: 'Admin' },
      { email: 'teacher@acme.edu', role: 'TEACHER', firstName: 'Acme', lastName: 'Teacher' },
      { email: 'proctor@acme.edu', role: 'PROCTOR', firstName: 'Sarah', lastName: 'Conner (Lead Proctor)' },
      { email: 'proctor@xebia.com', role: 'PROCTOR', firstName: 'Alex', lastName: 'Mercer (Senior Proctor)' },
      { email: 'john.doe@student.acme.edu', role: 'CANDIDATE', firstName: 'John', lastName: 'Doe' },
      { email: 'alex.smith@student.acme.edu', role: 'CANDIDATE', firstName: 'Alex', lastName: 'Smith' },
      { email: 'maria.garcia@student.acme.edu', role: 'CANDIDATE', firstName: 'Maria', lastName: 'Garcia' },
      { email: 'david.lee@student.acme.edu', role: 'CANDIDATE', firstName: 'David', lastName: 'Lee' },
      { email: 'sophia.chen@student.acme.edu', role: 'CANDIDATE', firstName: 'Sophia', lastName: 'Chen' },
    ];

    for (const u of usersToSeed) {
      await userClient.user.deleteMany({
        where: {
          email: u.email,
          tenantId: { not: tenant.id },
        },
      });
    }

    const createdUsers = [];
    for (const u of usersToSeed) {
      let existing = await userClient.user.findFirst({
        where: { email: u.email, tenantId: tenant.id },
      });
      if (!existing) {
        existing = await userClient.user.create({
          data: {
            tenantId: tenant.id,
            email: u.email,
            passwordHash,
            firstName: u.firstName,
            lastName: u.lastName,
            role: u.role,
            isActive: true,
            requiresPasswordReset: false,
          },
        });
      } else {
        existing = await userClient.user.update({
          where: { id: existing.id },
          data: {
            passwordHash,
            role: u.role,
            firstName: u.firstName,
            lastName: u.lastName,
            isActive: true,
          },
        });
      }
      createdUsers.push(existing);
      console.log(`✅ User synced [${u.role}]:`, u.email, `(ID: ${existing.id})`);
    }

    const proctorUser = createdUsers.find((u) => u.email === 'proctor@acme.edu');
    const candidates = createdUsers.filter((u) => u.role === 'CANDIDATE');

    // 3. Create/Update Proctored Exam
    let realExam = await examClient.exam.findFirst({
      where: { tenantId: tenant.id, title: 'Full Stack Engineering Assessment' },
    });

    if (!realExam) {
      realExam = await examClient.exam.create({
        data: {
          tenantId: tenant.id,
          title: 'Full Stack Engineering Assessment',
          description: 'Comprehensive software engineering certification exam with real-time AI and human proctoring.',
          instructions: 'Ensure your web camera and microphone are operational. Stay focused on the examination viewport.',
          status: 'PUBLISHED',
          duration: 60,
          totalMarks: 100,
          passingScore: 70,
          maxAttempts: 10,
          enableProctoring: true,
          proctoringMode: 'AI_HUMAN_REVIEW',
          proctoringFlags: ['MULTIPLE_FACES', 'NO_FACE', 'TAB_SWITCH', 'AUDIO_DETECTED', 'CAMERA_DISCONNECTED', 'DEVTOOLS_OPEN'],
          recordingConfig: 'BOTH',
          sensitivityNotifyLimit: 70,
          sensitivityWarningLimit: 50,
          sensitivityTerminationLimit: 30,
          autoTerminateOnTrustLimit: true,
          proctoringSettingsLocked: false,
          createdBy: proctorUser ? proctorUser.id : 'usr_proctor_01',
          sections: {
            create: [
              {
                title: 'Section 1: Frontend & React Architecture',
                description: 'Core concepts, state management, and performance',
                order: 1,
              },
              {
                title: 'Section 2: Backend & Database Security',
                description: 'Microservices, REST APIs, and database indexing',
                order: 2,
              },
            ],
          },
        },
      });
      console.log('✅ Created Real Proctored Exam:', realExam.id);
    } else {
      await examClient.exam.update({
        where: { id: realExam.id },
        data: { status: 'PUBLISHED', enableProctoring: true, proctoringMode: 'AI_HUMAN_REVIEW', maxAttempts: 10 },
      });
      console.log('✅ Exam synchronized:', realExam.id);
    }

    // 4. Assignments for candidates with LIVE WEBCAM FEEDS
    const assignmentPresets = [
      { candidate: candidates[0], trustScore: 96, sessionStatus: 'ACTIVE', startedOffset: 12, flagType: null },
      { candidate: candidates[1], trustScore: 68, sessionStatus: 'WARNED', startedOffset: 25, flagType: 'GAZE_DEV_DETECTED' },
      { candidate: candidates[2], trustScore: 48, sessionStatus: 'FLAGGED', startedOffset: 19, flagType: 'PHONE_DETECTED' },
      { candidate: candidates[3], trustScore: 88, sessionStatus: 'ACTIVE', startedOffset: 32, flagType: null },
      { candidate: candidates[4], trustScore: 100, sessionStatus: 'ACTIVE', startedOffset: 7, flagType: null },
    ];

    for (const preset of assignmentPresets) {
      if (!preset.candidate) continue;

      const candName = `${preset.candidate.firstName} ${preset.candidate.lastName || ''}`.trim();
      const webcamScreenshot = generateCandidateWebcamFrame(candName, preset.sessionStatus, preset.trustScore, preset.flagType);

      let assignment = await examClient.examAssignment.findFirst({
        where: { examId: realExam.id, candidateId: preset.candidate.id },
      });

      if (!assignment) {
        assignment = await examClient.examAssignment.create({
          data: {
            examId: realExam.id,
            tenantId: tenant.id,
            candidateId: preset.candidate.id,
            status: 'IN_PROGRESS',
            sessionStatus: preset.sessionStatus,
            startedAt: new Date(Date.now() - preset.startedOffset * 60 * 1000),
            trustScore: preset.trustScore,
            attemptsUsed: 0,
            totalMarks: 100,
            proctorWarnings: preset.sessionStatus === 'WARNED'
              ? JSON.stringify([{ id: 'w_01', message: 'Warning: Proctor noticed browser window focus loss.', timestamp: new Date().toISOString() }])
              : null,
          },
        });
        console.log(`✅ Created Active Live Session with Video Feed for ${candName}:`, assignment.id);
      } else {
        assignment = await examClient.examAssignment.update({
          where: { id: assignment.id },
          data: {
            tenantId: tenant.id,
            status: 'IN_PROGRESS',
            sessionStatus: preset.sessionStatus,
            trustScore: preset.trustScore,
            startedAt: new Date(Date.now() - preset.startedOffset * 60 * 1000),
            attemptsUsed: 0,
          },
        });
        console.log(`✅ Synced Active Live Session with Video Feed for ${candName}:`, assignment.id);
      }

      // Clear old incidents for this assignment and seed fresh incident with webcam frame
      try {
        await examClient.incident.deleteMany({ where: { assignmentId: assignment.id } });
        await examClient.incident.create({
          data: {
            assignmentId: assignment.id,
            flagType: preset.flagType || 'CAMERA_VERIFIED',
            severity: preset.sessionStatus === 'FLAGGED' ? 'HIGH' : preset.sessionStatus === 'WARNED' ? 'MEDIUM' : 'LOW',
            confidenceScore: 0.98,
            screenshot: webcamScreenshot,
            reviewerDecision: preset.sessionStatus === 'FLAGGED' ? 'PENDING' : 'DISMISSED',
          },
        });
      } catch (e) {
        console.error('Failed to attach incident webcam frame:', e);
      }
    }

    console.log('🎉 REAL CANDIDATE LIVE SESSIONS & WEBCAM FEEDS SUCCESSFULLY SEEDED!');
  } catch (err) {
    console.error('❌ Sync Error:', err);
  } finally {
    await tenantClient.$disconnect();
    await userClient.$disconnect();
    await examClient.$disconnect();
  }
}

seedRealData();
