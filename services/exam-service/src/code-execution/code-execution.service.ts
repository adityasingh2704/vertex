import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

const execAsync = promisify(exec);

interface SubmissionRequest {
  source_code: string;
  language_id: number;
  stdin?: string;
  expected_output?: string;
  cpu_time_limit?: number;
  memory_limit?: number;
}

export interface SubmissionResult {
  token: string;
  stdout: string | null;
  stderr: string | null;
  compile_output: string | null;
  message: string | null;
  status: {
    id: number;
    description: string;
  };
  time: string | null;
  memory: number | null;
}

interface BatchSubmissionRequest {
  submissions: SubmissionRequest[];
}

export interface Language {
  id: number;
  name: string;
}

@Injectable()
export class CodeExecutionService {
  private readonly logger = new Logger(CodeExecutionService.name);
  private readonly judge0: AxiosInstance;

  constructor() {
    const baseURL = process.env.JUDGE0_API_URL || 'http://localhost:2359';
    const authnToken = process.env.JUDGE0_AUTHN_TOKEN || '';
    const authzToken = process.env.JUDGE0_AUTHZ_TOKEN || '';
    const rapidApiKey = process.env.JUDGE0_RAPIDAPI_KEY || '';

    this.judge0 = axios.create({
      baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        ...(authnToken && { 'X-Judge0-Token': authnToken }),
        ...(authzToken && { 'X-Judge0-User': authzToken }),
        ...(rapidApiKey && {
          'X-RapidAPI-Key': rapidApiKey,
          'X-RapidAPI-Host': process.env.JUDGE0_RAPIDAPI_HOST || 'judge0-ce.p.rapidapi.com',
        }),
      },
    });

    this.logger.log(`Judge0 CE configured at ${baseURL}`);
  }

  private hasConfiguredJudge0(): boolean {
    const baseURL = process.env.JUDGE0_API_URL || '';
    const rapidApiKey = process.env.JUDGE0_RAPIDAPI_KEY || '';
    if (baseURL.includes('rapidapi.com')) {
      return Boolean(rapidApiKey && rapidApiKey !== 'placeholder');
    }
    return Boolean(baseURL);
  }

  /**
   * Submit code for execution and wait for the result.
   */
  async submitAndWait(dto: SubmissionRequest): Promise<SubmissionResult> {
    if (!this.hasConfiguredJudge0()) {
      this.logger.warn('Judge0 not configured; using localExecute fallback.');
      return this.localExecute(dto.source_code, dto.language_id, dto.stdin || '');
    }

    try {
      const response = await this.judge0.post('/submissions?base64_encoded=false&wait=true', {
        source_code: dto.source_code,
        language_id: dto.language_id,
        stdin: dto.stdin || '',
        expected_output: dto.expected_output || null,
        cpu_time_limit: dto.cpu_time_limit || null,
        memory_limit: dto.memory_limit || null,
      });

      this.logger.log(`Submission completed: status=${response.data.status?.description}`);
      return response.data;
    } catch (error: any) {
      if (process.env.NODE_ENV === 'production' && this.hasConfiguredJudge0()) {
        this.logger.error(`Judge0 submission failed in production: ${error.message}`);
        throw new HttpException('Code execution service (Judge0) is unavailable', HttpStatus.SERVICE_UNAVAILABLE);
      }
      this.logger.error(`Judge0 submission failed: ${error.message}. Falling back to local execution (dev only).`);
      return this.localExecute(dto.source_code, dto.language_id, dto.stdin || '');
    }
  }

  /**
   * Submit code asynchronously and return the token for polling.
   */
  async submitAsync(dto: SubmissionRequest): Promise<{ token: string }> {
    if (!this.hasConfiguredJudge0()) {
      this.logger.warn('Judge0 not configured; using local execution simulation.');
      return { token: 'local-token' };
    }

    try {
      const response = await this.judge0.post('/submissions?base64_encoded=false&wait=false', {
        source_code: dto.source_code,
        language_id: dto.language_id,
        stdin: dto.stdin || '',
        expected_output: dto.expected_output || null,
        cpu_time_limit: dto.cpu_time_limit || null,
        memory_limit: dto.memory_limit || null,
      });

      this.logger.log(`Submission queued: token=${response.data.token}`);
      return { token: response.data.token };
    } catch (error: any) {
      if (process.env.NODE_ENV === 'production' && this.hasConfiguredJudge0()) {
        this.logger.error(`Judge0 async submission failed in production: ${error.message}`);
        throw new HttpException('Code execution service (Judge0) is unavailable', HttpStatus.SERVICE_UNAVAILABLE);
      }
      this.logger.error(`Judge0 async submission failed: ${error.message}. Falling back to local execution simulation (dev only).`);
      return { token: 'local-token' };
    }
  }

  /**
   * Get the result of a submission by its token.
   */
  async getSubmission(token: string): Promise<SubmissionResult> {
    try {
      const response = await this.judge0.get(
        `/submissions/${token}?base64_encoded=false&fields=token,stdout,stderr,compile_output,message,status,time,memory`,
      );
      return response.data;
    } catch (error: any) {
      this.logger.error(`Failed to fetch submission ${token}: ${error.message}`);
      if (token === 'local-token') {
        return {
          token: 'local-token',
          status: { id: 3, description: 'Accepted' },
          stdout: 'Simulated output',
          stderr: null,
          compile_output: null,
          message: null,
          time: '0.01',
          memory: 1024
        };
      }
      throw new HttpException('Judge0 service is unavailable', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  /**
   * Submit a batch of submissions and wait for all results.
   */
  async submitBatch(dto: BatchSubmissionRequest): Promise<SubmissionResult[]> {
    if (!this.hasConfiguredJudge0()) {
      this.logger.warn('Judge0 not configured; using sequential localExecute fallback.');
      const results: SubmissionResult[] = [];
      for (const sub of dto.submissions) {
        const res = await this.localExecute(sub.source_code, sub.language_id, sub.stdin || '');
        results.push(res);
      }
      return results;
    }

    try {
      // Submit batch
      const response = await this.judge0.post('/submissions/batch?base64_encoded=false', {
        submissions: dto.submissions.map((s) => ({
          source_code: s.source_code,
          language_id: s.language_id,
          stdin: s.stdin || '',
          expected_output: s.expected_output || null,
          cpu_time_limit: s.cpu_time_limit || null,
          memory_limit: s.memory_limit || null,
        })),
      });

      const tokens: string[] = response.data.map((r: any) => r.token);
      this.logger.log(`Batch submitted: ${tokens.length} submissions`);

      // Poll until all are done (max 30 seconds)
      const maxWait = 30000;
      const pollInterval = 1000;
      const startTime = Date.now();

      while (Date.now() - startTime < maxWait) {
        const tokenQuery = tokens.join(',');
        const batchResult = await this.judge0.get(
          `/submissions/batch?tokens=${tokenQuery}&base64_encoded=false&fields=token,stdout,stderr,compile_output,message,status,time,memory`,
        );

        const results: SubmissionResult[] = batchResult.data.submissions;
        const allDone = results.every((r) => r.status.id >= 3); // status >= 3 means finished

        if (allDone) {
          return results;
        }

        await new Promise((resolve) => setTimeout(resolve, pollInterval));
      }

      // Return whatever we have after timeout
      const finalResult = await this.judge0.get(
        `/submissions/batch?tokens=${tokens.join(',')}&base64_encoded=false&fields=token,stdout,stderr,compile_output,message,status,time,memory`,
      );
      return finalResult.data.submissions;
    } catch (error: any) {
      if (process.env.NODE_ENV === 'production' && this.hasConfiguredJudge0()) {
        this.logger.error(`Judge0 batch submission failed in production: ${error.message}`);
        throw new HttpException('Code execution service (Judge0) is unavailable', HttpStatus.SERVICE_UNAVAILABLE);
      }
      this.logger.error(`Judge0 batch submission failed: ${error.message}. Falling back to sequential local execution (dev only).`);
      const results: SubmissionResult[] = [];
      for (const sub of dto.submissions) {
        const res = await this.localExecute(sub.source_code, sub.language_id, sub.stdin || '');
        results.push(res);
      }
      return results;
    }
  }

  /**
   * Run code against multiple test cases and return results for each.
   */
  async runTestCases(
    sourceCode: string,
    languageId: number,
    testCases: Array<{ input: string; expectedOutput: string }>,
  ): Promise<{
    passed: number;
    total: number;
    results: Array<{
      testCase: number;
      passed: boolean;
      input: string;
      expectedOutput: string;
      actualOutput: string | null;
      status: string;
      time: string | null;
      memory: number | null;
      error: string | null;
    }>;
  }> {
    const batchResult = await this.submitBatch({
      submissions: testCases.map((tc) => ({
        source_code: sourceCode,
        language_id: languageId,
        stdin: tc.input,
        expected_output: tc.expectedOutput,
      })),
    });

    let passed = 0;
    const results = batchResult.map((result, idx) => {
      const expected = testCases[idx].expectedOutput ? testCases[idx].expectedOutput.trim() : '';
      const actual = result.stdout ? result.stdout.trim() : '';
      const isPassed = result.status.id === 3 && (expected === '' || actual === expected);
      if (isPassed) passed++;

      return {
        testCase: idx + 1,
        passed: isPassed,
        input: testCases[idx].input,
        expectedOutput: testCases[idx].expectedOutput,
        actualOutput: result.stdout,
        status: isPassed ? 'Accepted' : result.status.description,
        time: result.time,
        memory: result.memory,
        error: result.stderr || result.compile_output || null,
      };
    });

    return { passed, total: testCases.length, results };
  }

  /**
   * Get all supported languages from Judge0.
   */
  async getLanguages(): Promise<Language[]> {
    try {
      const response = await this.judge0.get('/languages');
      return response.data;
    } catch (error: any) {
      this.logger.error(`Failed to fetch languages: ${error.message}. Returning fallback.`);
      return [
        { id: 54, name: 'C++ (GCC 9.2.0)' },
        { id: 62, name: 'Java (OpenJDK 13.0.1)' },
        { id: 63, name: 'JavaScript (Node.js 12.14.0)' },
        { id: 71, name: 'Python (3.8.1)' },
        { id: 50, name: 'C (GCC 9.2.0)' },
        { id: 60, name: 'Go (1.13.5)' }
      ];
    }
  }

  /**
   * Get Judge0 system info (version, supported languages count, etc.)
   */
  async getSystemInfo(): Promise<any> {
    try {
      const response = await this.judge0.get('/system_info');
      return response.data;
    } catch (error: any) {
      this.logger.error(`Failed to fetch system info: ${error.message}. Returning fallback.`);
      return {
        version: '1.13.0-local-fallback',
        languages: [
          { id: 54, name: 'C++ (GCC 9.2.0)' },
          { id: 62, name: 'Java (OpenJDK 13.0.1)' },
          { id: 63, name: 'JavaScript (Node.js 12.14.0)' },
          { id: 71, name: 'Python (3.8.1)' },
          { id: 50, name: 'C (GCC 9.2.0)' },
          { id: 60, name: 'Go (1.13.5)' }
        ]
      };
    }
  }

  /**
   * Resolve a compiler/runtime executable on Windows even when the running process
   * inherited an older PATH (e.g. after winget install). Returns { exe, binDir }.
   */
  private resolveExecutable(name: string): { exe: string; binDir?: string } {
    if (process.platform !== 'win32') {
      return { exe: name };
    }
    const exeName = name.endsWith('.exe') ? name : `${name}.exe`;
    const pathDirs = (process.env.PATH || '').split(';').filter(Boolean);
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const wingetPkgDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
    const extraDirs: string[] = [
      'C:\\msys64\\ucrt64\\bin',
      'C:\\msys64\\mingw64\\bin',
      'C:\\mingw64\\bin',
      'C:\\MinGW\\bin',
      'C:\\ProgramData\\chocolatey\\bin',
    ];
    try {
      if (fs.existsSync(wingetPkgDir)) {
        for (const entry of fs.readdirSync(wingetPkgDir)) {
          const candidate = path.join(wingetPkgDir, entry, 'mingw64', 'bin');
          if (fs.existsSync(candidate)) extraDirs.push(candidate);
        }
      }
    } catch { }

    for (const dir of [...pathDirs, ...extraDirs]) {
      const fullPath = path.join(dir, exeName);
      if (fs.existsSync(fullPath)) {
        return { exe: fullPath, binDir: dir };
      }
    }
    return { exe: name };
  }

  private async wandboxExecute(
    source_code: string,
    languageId: number,
    stdin: string,
  ): Promise<SubmissionResult> {
    const compilerMap: Record<number, { compiler: string; options?: string }> = {
      50: { compiler: 'gcc-head-c' },
      54: { compiler: 'gcc-head', options: 'c++17,O2' },
      15: { compiler: 'gcc-head', options: 'c++17,O2' },
      53: { compiler: 'gcc-head', options: 'c++17,O2' },
      105: { compiler: 'gcc-head', options: 'c++17,O2' },
      60: { compiler: 'go-1.27.4' },
      62: { compiler: 'openjdk-jdk-22+36' },
      63: { compiler: 'nodejs-20.17.0' },
      102: { compiler: 'nodejs-20.17.0' },
      70: { compiler: 'cpython-head' },
      71: { compiler: 'cpython-head' },
      116: { compiler: 'cpython-head' },
    };

    const target = compilerMap[languageId] || { compiler: 'cpython-head' };
    const code =
      languageId === 62
        ? source_code.replace(/\bpublic\s+class\s+/g, 'class ')
        : source_code;

    const startTime = Date.now();
    try {
      const { data } = await axios.post(
        'https://wandbox.org/api/compile.json',
        {
          compiler: target.compiler,
          code,
          stdin: stdin || '',
          ...(target.options ? { options: target.options } : {}),
        },
        { timeout: 25000, headers: { 'Content-Type': 'application/json' } },
      );

      const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
      const hasCompileErr = Boolean(data.compiler_error && data.compiler_error.trim());
      const exitCode = String(data.status ?? '0');

      let status = { id: 3, description: 'Accepted' };
      if (hasCompileErr) {
        status = { id: 6, description: 'Compilation Error' };
      } else if (exitCode !== '0') {
        status = { id: 11, description: 'Runtime Error (NZEC)' };
      }

      return {
        token: 'wandbox-token',
        status,
        stdout: data.program_output || null,
        stderr: data.program_error || null,
        compile_output: data.compiler_error || null,
        message: hasCompileErr ? 'Compilation Error' : exitCode !== '0' ? 'Runtime Error' : null,
        time: elapsed,
        memory: 8192,
      };
    } catch (err: any) {
      this.logger.error(`Wandbox execution failed: ${err.message}`);
      return {
        token: 'wandbox-token',
        status: { id: 13, description: 'Internal Error' },
        stdout: null,
        stderr: `Code execution failed: ${err.message}`,
        compile_output: null,
        message: 'Internal Error',
        time: ((Date.now() - startTime) / 1000).toFixed(2),
        memory: 0,
      };
    }
  }

  /**
   * Private helper to compile/execute code locally on the host machine.
   */
  private async localExecute(
    source_code: string,
    language_id: number,
    stdin: string
  ): Promise<SubmissionResult> {
    const langId = Number(language_id);
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xe-judge-'));
    let fileExt = '';
    let runExe = '';
    let runArgs: string[] = [];
    let compileCommand = '';
    let sourceFile = '';
    let outFile = '';

    let resolvedId = langId;
    if (isNaN(resolvedId) || !resolvedId) {
      if (source_code.includes('console.log') || source_code.includes('require(') || source_code.includes('process.stdin') || source_code.includes('const ') || source_code.includes('function ')) {
        resolvedId = 63;
      } else if (source_code.includes('#include')) {
        resolvedId = 54;
      } else if (source_code.includes('public class') || source_code.includes('System.out')) {
        resolvedId = 62;
      } else {
        resolvedId = 71;
      }
    }

    // On cloud hosts (like Render Node containers) without native compilers, use Wandbox for non-JS languages
    if (process.env.NODE_ENV === 'production' && resolvedId !== 63 && resolvedId !== 102) {
      return this.wandboxExecute(source_code, resolvedId, stdin);
    }

    let compileBinDir: string | undefined;
    if (resolvedId === 54 || resolvedId === 15 || resolvedId === 53 || resolvedId === 105) { // C++
      fileExt = '.cpp';
      sourceFile = path.join(tempDir, `main${fileExt}`);
      outFile = path.join(tempDir, process.platform === 'win32' ? 'main.exe' : 'main');
      fs.writeFileSync(sourceFile, source_code);
      const gpp = this.resolveExecutable('g++');
      compileBinDir = gpp.binDir;
      compileCommand = `"${gpp.exe}" -O2 -std=c++17 "${sourceFile}" -o "${outFile}"`;
      runExe = outFile;
    } else if (resolvedId === 50) { // C
      fileExt = '.c';
      sourceFile = path.join(tempDir, `main${fileExt}`);
      outFile = path.join(tempDir, process.platform === 'win32' ? 'main.exe' : 'main');
      fs.writeFileSync(sourceFile, source_code);
      const gcc = this.resolveExecutable('gcc');
      compileBinDir = gcc.binDir;
      compileCommand = `"${gcc.exe}" -O2 "${sourceFile}" -o "${outFile}"`;
      runExe = outFile;
    } else if (resolvedId === 60) { // Go
      fileExt = '.go';
      sourceFile = path.join(tempDir, `main${fileExt}`);
      fs.writeFileSync(sourceFile, source_code);
      runExe = 'go';
      runArgs = ['run', sourceFile];
    } else if (resolvedId === 71 || resolvedId === 70 || resolvedId === 116) { // Python
      fileExt = '.py';
      sourceFile = path.join(tempDir, `main${fileExt}`);
      fs.writeFileSync(sourceFile, source_code);
      runExe = 'python';
      runArgs = [sourceFile];
    } else if (resolvedId === 63 || resolvedId === 102) { // JS
      fileExt = '.js';
      sourceFile = path.join(tempDir, `main${fileExt}`);
      fs.writeFileSync(sourceFile, source_code);
      runExe = 'node';
      runArgs = [sourceFile];
    } else if (resolvedId === 62) { // Java
      fileExt = '.java';
      const classMatch = source_code.match(/public\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
      const className = classMatch ? classMatch[1] : 'Main';
      sourceFile = path.join(tempDir, `${className}${fileExt}`);
      fs.writeFileSync(sourceFile, source_code);
      compileCommand = `javac "${sourceFile}"`;
      runExe = 'java';
      runArgs = ['-cp', tempDir, className];
    } else {
      fileExt = '.py';
      sourceFile = path.join(tempDir, `main${fileExt}`);
      fs.writeFileSync(sourceFile, source_code);
      runExe = 'python';
      runArgs = [sourceFile];
    }

    const execEnv = compileBinDir
      ? { ...process.env, PATH: `${compileBinDir};${process.env.PATH || ''}` }
      : process.env;

    try {
      if (compileCommand) {
        await execAsync(compileCommand, { timeout: 25000, windowsHide: true, env: execEnv });
      }

      const startTime = Date.now();
      const result = await new Promise<SubmissionResult>((resolve) => {
        const child = spawn(runExe, runArgs, {
          cwd: tempDir,
          windowsHide: true,
          env: execEnv,
        });

        let stdout = '';
        let stderr = '';
        let timedOut = false;

        const timer = setTimeout(() => {
          timedOut = true;
          try { child.kill('SIGKILL'); } catch { }
        }, 5000);

        child.stdout.on('data', (chunk) => {
          stdout += chunk.toString();
        });
        child.stderr.on('data', (chunk) => {
          stderr += chunk.toString();
        });

        child.on('error', (err) => {
          clearTimeout(timer);
          resolve({
            token: 'local-token',
            status: { id: 12, description: 'Runtime Error' },
            stdout: stdout || null,
            stderr: err.message,
            compile_output: null,
            message: 'Runtime Error',
            time: ((Date.now() - startTime) / 1000).toFixed(2),
            memory: 4096,
          });
        });

        child.on('close', (code) => {
          clearTimeout(timer);
          const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
          if (timedOut) {
            resolve({
              token: 'local-token',
              status: { id: 5, description: 'Time Limit Exceeded' },
              stdout,
              stderr: 'Time Limit Exceeded (5s Limit)',
              compile_output: null,
              message: 'Time Limit Exceeded',
              time: '5.00',
              memory: 124000,
            });
          } else if (code !== 0) {
            resolve({
              token: 'local-token',
              status: { id: 11, description: 'Runtime Error (NZEC)' },
              stdout,
              stderr: stderr || `Process exited with code ${code}`,
              compile_output: null,
              message: 'Runtime Error (NZEC)',
              time: elapsed,
              memory: 4096,
            });
          } else {
            resolve({
              token: 'local-token',
              status: { id: 3, description: 'Accepted' },
              stdout,
              stderr: stderr || null,
              compile_output: null,
              message: null,
              time: elapsed,
              memory: 8192,
            });
          }
        });

        if (stdin) {
          child.stdin.write(stdin.endsWith('\n') ? stdin : `${stdin}\n`);
        }
        child.stdin.end();
      });

      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch { }
      return result;

    } catch (realError: any) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch { }

      const errOutput = realError?.stderr?.toString?.() || realError?.message || 'Compilation or execution failed';
      const isMissingCompiler =
        /is not recognized as an internal or external command|ENOENT|not found/i.test(errOutput);
      const formattedOutput = isMissingCompiler
        ? `Local compiler not found (${errOutput.trim()}). Please install the required compiler/runtime locally and ensure it is on your PATH.`
        : errOutput;

      return {
        token: 'local-token',
        status: { id: compileCommand ? 6 : 12, description: compileCommand ? 'Compilation Error' : 'Runtime Error' },
        stdout: null,
        stderr: compileCommand ? null : formattedOutput,
        compile_output: compileCommand ? formattedOutput : null,
        message: compileCommand ? 'Compilation Error' : 'Runtime Error',
        time: '0.01',
        memory: 1024,
      };
    }
  }
}
