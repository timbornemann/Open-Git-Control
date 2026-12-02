import { nativeMessage, nativeErrorMessage } from './nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { randomUUID } from 'crypto';
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import { BrowserWindow } from 'electron';
import { getRepositoryRunPlatform, getRunPlatformCommand, isRepositoryRunActionConfigured } from '../../src/types/repositoryRun';
import type {
  RepositoryRunActionId,
  RepositoryRunConfigDto,
  RepositoryRunEventDto,
  RepositoryRunOutputLineDto,
  RepositoryRunStateDto,
  RepositoryRunStepDto,
} from '../../src/types/repositoryRun';
import type { RepositoryRunConfigService } from './RepositoryRunConfigService';
import { IpcChannel } from '../../src/types/ipcContract';
import { normalizeTerminalText, TerminalTextSanitizer } from '../../src/shared/terminalText';
import { windowsSystemExecutable } from '../system-tools/windowsSystemExecutable';
import { repositoryPathKey } from './activeRepositoryAuthorization';
import { getShellInvocation } from './RepositoryRunShell';
import { RepositoryRunPrerequisites } from './RepositoryRunPrerequisites';
import { getRepositoryRunPrerequisiteIssues, RUN_PREREQUISITE_ERROR_PREFIX } from '../../src/shared/repositoryRunPrerequisites';

const MAX_OUTPUT_LINES = 4_000;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const MAX_OUTPUT_LINE_BYTES = 64 * 1024;
const OUTPUT_BATCH_LINES = 256;
const OUTPUT_BATCH_BYTES = 64 * 1024;
const DEFAULT_STOP_GRACE_MS = 2_000;
const DEFAULT_FORCE_STOP_WAIT_MS = 2_000;
const ignoreLateChildError = (): void => undefined;

type ActiveRun = RepositoryRunStateDto & {
  config: RepositoryRunConfigDto;
  child: ChildProcessWithoutNullStreams | null;
  cancelled: boolean;
  outputBytes: number;
  outputStart: number;
  discardedOutputBytes: number;
  pendingOutput: RepositoryRunOutputLineDto[];
  pendingOutputBytes: number;
  outputTimer: NodeJS.Timeout | null;
  sequence: number;
  streamRemainders: Record<'stdout' | 'stderr', Buffer>;
  streamLineOpen: Record<'stdout' | 'stderr', boolean>;
  streamLastWasCarriageReturn: Record<'stdout' | 'stderr', boolean>;
  streamSanitizers: Record<'stdout' | 'stderr', TerminalTextSanitizer>;
  stopTimer: NodeJS.Timeout | null;
  forceStopTimer: NodeJS.Timeout | null;
  hardKillRequested: boolean;
  resolveActiveStep: (() => void) | null;
};

export class RepositoryRunService {
  private activeRun: ActiveRun | null = null;
  private terminationUnconfirmedChild: ChildProcessWithoutNullStreams | null = null;

  constructor(
    private readonly configService: RepositoryRunConfigService,
    private readonly stopGraceMs = DEFAULT_STOP_GRACE_MS,
    private readonly forceStopWaitMs = DEFAULT_FORCE_STOP_WAIT_MS,
    private readonly prerequisites = new RepositoryRunPrerequisites(),
  ) {}

  getState(): RepositoryRunStateDto | null {
    return this.activeRun ? this.snapshot(this.activeRun) : null;
  }
  isRepositoryBusy(repoPath: string): boolean {
    return Boolean(
      this.activeRun &&
      repositoryPathKey(this.activeRun.repoPath) === repositoryPathKey(repoPath) &&
      (this.activeRun.status === 'running' || this.terminationUnconfirmedChild),
    );
  }

  /**
   * `authorize` receives the exact configuration that will run, after it was
   * read and validated; it must reject unapproved repository commands.
   */
  async start(repoPath: string, action: RepositoryRunActionId, authorize?: (config: RepositoryRunConfigDto) => Promise<void>): Promise<RepositoryRunStateDto> {
    const assertCanStart = (): void => {
      if (this.activeRun?.status === 'running') throw new NativeMessageError('backend.repositoryRun.anotherRepositoryCommandAlreadyRunning');
      if (this.terminationUnconfirmedChild) {
        throw new NativeMessageError('backend.repositoryRun.previousRepositoryCommandMayStillRunningWaitUntil');
      }
    };
    assertCanStart();
    const configState = this.configService.read(repoPath);
    if (!configState.config) throw new Error(configState.error || nativeMessage('backend.repositoryRun.runConfigurationInvalid'));
    if (!isRepositoryRunActionConfigured(configState.config, action, getRepositoryRunPlatform(process.platform))) {
      throw new NativeMessageError('backend.repositoryRun.actionActionNotConfiguredPlatform', { action });
    }
    const checks = await this.prerequisites.check(repoPath, configState.config.actions[action].steps);
    assertCanStart();
    const issues = getRepositoryRunPrerequisiteIssues(configState.config.actions[action].steps, checks);
    if (issues.missing.length || issues.unknown.length) throw new Error(`${RUN_PREREQUISITE_ERROR_PREFIX}${JSON.stringify(issues)}`);
    if (authorize) {
      await authorize(configState.config);
      // The approval dialog can stay open while another run starts.
      assertCanStart();
    }

    const run: ActiveRun = {
      runId: randomUUID(),
      repoPath,
      action,
      status: 'running',
      startedAt: Date.now(),
      activeStepIndex: 0,
      stepCount: configState.config.actions[action].steps.length,
      steps: configState.config.actions[action].steps.map((step) => ({
        label: step.label,
        parser: step.parser,
        ...getRunPlatformCommand(step, getRepositoryRunPlatform(process.platform)),
      })),
      output: [],
      config: configState.config,
      child: null,
      cancelled: false,
      outputBytes: 0,
      outputStart: 0,
      discardedOutputBytes: 0,
      pendingOutput: [],
      pendingOutputBytes: 0,
      outputTimer: null,
      sequence: 0,
      streamRemainders: { stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) },
      streamLineOpen: { stdout: false, stderr: false },
      streamLastWasCarriageReturn: { stdout: false, stderr: false },
      streamSanitizers: { stdout: new TerminalTextSanitizer(), stderr: new TerminalTextSanitizer() },
      stopTimer: null,
      forceStopTimer: null,
      hardKillRequested: false,
      resolveActiveStep: null,
    };
    this.activeRun = run;
    this.emitState();
    void this.execute(run);
    return this.snapshot(run);
  }

  stop(runId?: string): boolean {
    const run = this.activeRun;
    if (!run || run.status !== 'running' || (runId && run.runId !== runId)) return false;
    run.cancelled = true;
    this.appendSystemLine(run, nativeMessage('output.repositoryRun.stoppingCommand'));
    const child = run.child;
    if (child?.pid) {
      this.signalProcessTree(run, false);
      if (!run.hardKillRequested) {
        run.stopTimer = setTimeout(() => this.escalateStop(run), this.stopGraceMs);
        run.stopTimer.unref?.();
      }
    } else {
      run.resolveActiveStep?.();
    }
    return true;
  }

  dispose(): void {
    this.stop();
    if (this.activeRun) this.flushOutput(this.activeRun);
  }

  private async execute(run: ActiveRun): Promise<void> {
    try {
      const steps = run.config.actions[run.action].steps;
      for (let index = 0; index < steps.length; index += 1) {
        if (run.cancelled) break;
        run.activeStepIndex = index;
        this.appendSystemLine(
          run,
          nativeMessage('output.repositoryRun.startingStepValueCountValueValue', { value: index + 1, count: steps.length, valueValue: steps[index].label }),
        );
        this.emitState();
        const exitCode = await this.executeStep(run, steps[index]);
        // A process is a step boundary even when it did not finish its last
        // line. Flush now so output cannot be prepended to the next step and
        // parsed with that step's parser.
        this.flushRemainders(run, index);
        if (run.cancelled) break;
        if (exitCode !== 0) {
          run.status = 'failed';
          run.exitCode = exitCode;
          run.message = nativeMessage('output.repositoryRun.stepValueFailedExitCodeExitCode', { value: index + 1, exitCode });
          this.appendSystemLine(run, run.message);
          return;
        }
      }
      if (run.cancelled) {
        run.status = 'cancelled';
        run.message = nativeMessage('output.repositoryRun.commandStoppedByUser');
      } else {
        run.status = 'succeeded';
        run.exitCode = 0;
        run.message = nativeMessage('output.repositoryRun.commandCompletedSuccessfully');
        this.appendSystemLine(run, run.message);
      }
    } catch (error) {
      run.status = run.cancelled ? 'cancelled' : 'failed';
      run.message = error instanceof Error ? nativeErrorMessage(error) : nativeMessage('output.repositoryRun.commandCouldNotStarted');
      this.appendSystemLine(run, run.message);
    } finally {
      this.clearStopTimers(run);
      run.child = null;
      run.resolveActiveStep = null;
      run.finishedAt = Date.now();
      this.flushRemainders(run);
      this.emitState();
    }
  }

  private executeStep(run: ActiveRun, step: RepositoryRunStepDto): Promise<number> {
    const platformCommand = getRunPlatformCommand(step, getRepositoryRunPlatform(process.platform));
    if (!platformCommand) return Promise.reject(new NativeMessageError('backend.repositoryRun.stepLabelNotConfiguredPlatform', { label: step.label }));
    const invocation = getShellInvocation(platformCommand.shell, platformCommand.command);
    return new Promise((resolve, reject) => {
      const child = spawn(invocation.executable, invocation.args, {
        cwd: run.repoPath,
        detached: process.platform !== 'win32',
        env: process.env,
        windowsHide: true,
      });
      run.child = child;
      let settled = false;
      const onStdout = (chunk: Buffer | string): void => {
        if (!settled) this.appendOutput(run, 'stdout', chunk);
      };
      const onStderr = (chunk: Buffer | string): void => {
        if (!settled) this.appendOutput(run, 'stderr', chunk);
      };
      const onError = (error: Error): void => settle(() => reject(error));
      const onClose = (code: number | null): void => settle(() => resolve(code ?? (run.cancelled ? 0 : 1)));
      const settle = (callback: () => void): void => {
        if (settled) return;
        settled = true;
        this.clearStopTimers(run);
        run.resolveActiveStep = null;
        child.stdout.off('data', onStdout);
        child.stderr.off('data', onStderr);
        child.off('error', onError);
        child.off('close', onClose);
        child.once('error', ignoreLateChildError);
        callback();
      };
      run.resolveActiveStep = () => settle(() => resolve(0));
      child.stdout.on('data', onStdout);
      child.stderr.on('data', onStderr);
      child.once('error', onError);
      child.once('close', onClose);
    });
  }

  private signalProcessTree(run: ActiveRun, force: boolean): void {
    const child = run.child;
    if (!child?.pid) return;

    if (process.platform === 'win32') {
      const args = ['/pid', String(child.pid), '/t', ...(force ? ['/f'] : [])];
      let killer: ReturnType<typeof spawn>;
      try {
        killer = spawn(windowsSystemExecutable('taskkill.exe'), args, { windowsHide: true });
      } catch (error) {
        this.appendSystemLine(
          run,
          nativeMessage('output.repositoryRun.couldNotValueProcessTreeDetail', { value: force ? 'force-stop' : 'stop', detail: nativeErrorMessage(error) }),
        );
        if (!force) this.escalateStop(run);
        return;
      }
      let handled = false;
      const handleFailure = (message: string): void => {
        if (handled) return;
        handled = true;
        this.appendSystemLine(run, message);
        if (!force) this.escalateStop(run);
      };
      killer.once('error', (error) =>
        handleFailure(nativeMessage('output.repositoryRun.couldNotValueProcessTreeMessage', { value: force ? 'force-stop' : 'stop', message: error.message })),
      );
      killer.once('close', (code) => {
        if (code !== 0) handleFailure(nativeMessage('output.repositoryRun.taskkillExitedCodeValue', { value: code ?? 'unknown' }));
      });
      return;
    }

    const signal = force ? 'SIGKILL' : 'SIGTERM';
    try {
      process.kill(-child.pid, signal);
    } catch {
      try {
        child.kill(signal);
      } catch (error) {
        this.appendSystemLine(run, nativeMessage('output.repositoryRun.couldNotSendSignalDetail', { signal, detail: nativeErrorMessage(error) }));
      }
    }
  }

  private escalateStop(run: ActiveRun): void {
    if (run.status !== 'running' || !run.cancelled || run.hardKillRequested) return;
    run.hardKillRequested = true;
    if (run.stopTimer) {
      clearTimeout(run.stopTimer);
      run.stopTimer = null;
    }
    this.appendSystemLine(run, nativeMessage('output.repositoryRun.commandDidNotStopInTimeForceStopping'));
    this.signalProcessTree(run, true);
    run.forceStopTimer = setTimeout(() => {
      if (run.status === 'running' && run.cancelled) {
        this.appendSystemLine(run, nativeMessage('output.repositoryRun.processTerminationCouldNotConfirmedMarkingCommandAs'));
        if (run.child) this.blockNewRunsUntilExit(run.child);
        run.resolveActiveStep?.();
      }
    }, this.forceStopWaitMs);
    run.forceStopTimer.unref?.();
  }

  private blockNewRunsUntilExit(child: ChildProcessWithoutNullStreams): void {
    this.terminationUnconfirmedChild = child;
    const release = (): void => {
      child.off('exit', release);
      child.off('close', release);
      if (this.terminationUnconfirmedChild === child) this.terminationUnconfirmedChild = null;
    };
    child.once('exit', release);
    child.once('close', release);
  }

  private clearStopTimers(run: ActiveRun): void {
    if (run.stopTimer) clearTimeout(run.stopTimer);
    if (run.forceStopTimer) clearTimeout(run.forceStopTimer);
    run.stopTimer = null;
    run.forceStopTimer = null;
  }

  private appendSystemLine(run: ActiveRun, text: string): void {
    this.appendLine(run, 'system', text, run.activeStepIndex);
  }

  private appendOutput(run: ActiveRun, stream: 'stdout' | 'stderr', chunk: Buffer | string): void {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8');
    let segmentStart = 0;
    for (let index = 0; index < bytes.length; index += 1) {
      const byte = bytes[index];
      if (byte !== 10 && byte !== 13) {
        run.streamLastWasCarriageReturn[stream] = false;
        continue;
      }

      this.appendOutputSegment(run, stream, bytes.subarray(segmentStart, index));
      if (byte === 10 && run.streamLastWasCarriageReturn[stream]) {
        run.streamLastWasCarriageReturn[stream] = false;
      } else {
        this.finishOutputLine(run, stream);
        run.streamLastWasCarriageReturn[stream] = byte === 13;
      }
      segmentStart = index + 1;
    }
    this.appendOutputSegment(run, stream, bytes.subarray(segmentStart));
  }

  private appendOutputSegment(run: ActiveRun, stream: 'stdout' | 'stderr', segment: Buffer): void {
    if (segment.length === 0) return;
    run.streamLineOpen[stream] = true;
    let offset = 0;
    while (offset < segment.length) {
      const remainder = run.streamRemainders[stream];
      const take = Math.min(segment.length - offset, MAX_OUTPUT_LINE_BYTES - remainder.length + 4);
      const nextSlice = segment.subarray(offset, offset + take);
      const combined = remainder.length > 0 ? Buffer.concat([remainder, nextSlice]) : nextSlice;
      offset += take;

      if (combined.length < MAX_OUTPUT_LINE_BYTES) {
        run.streamRemainders[stream] = Buffer.from(combined);
        continue;
      }

      let safeEnd = Math.min(MAX_OUTPUT_LINE_BYTES, combined.length);
      while (safeEnd > 0 && safeEnd < combined.length && (combined[safeEnd] & 0xc0) === 0x80) safeEnd -= 1;
      if (safeEnd === 0) safeEnd = Math.min(MAX_OUTPUT_LINE_BYTES, combined.length);
      this.appendLine(run, stream, combined.subarray(0, safeEnd).toString('utf8'), run.activeStepIndex);
      run.streamRemainders[stream] = Buffer.from(combined.subarray(safeEnd));
    }
  }

  private finishOutputLine(run: ActiveRun, stream: 'stdout' | 'stderr', stepIndex = run.activeStepIndex): void {
    const remainder = run.streamRemainders[stream];
    if (remainder.length > 0) {
      this.appendLine(run, stream, remainder.toString('utf8'), stepIndex);
    } else if (!run.streamLineOpen[stream]) {
      this.appendLine(run, stream, '', stepIndex);
    }
    run.streamRemainders[stream] = Buffer.alloc(0);
    run.streamLineOpen[stream] = false;
    run.streamSanitizers[stream].write('\n');
  }

  private flushRemainders(run: ActiveRun, stepIndex = run.activeStepIndex): void {
    for (const stream of ['stdout', 'stderr'] as const) {
      const remainder = run.streamRemainders[stream];
      if (remainder.length > 0) this.appendLine(run, stream, remainder.toString('utf8'), stepIndex);
      run.streamRemainders[stream] = Buffer.alloc(0);
      run.streamLineOpen[stream] = false;
      run.streamLastWasCarriageReturn[stream] = false;
      run.streamSanitizers[stream] = new TerminalTextSanitizer();
    }
  }

  private appendLine(run: ActiveRun, stream: RepositoryRunOutputLineDto['stream'], text: string, stepIndex: number): void {
    const original = text;
    text = normalizeTerminalText(stream === 'system' ? text : run.streamSanitizers[stream].write(text));
    if (original && !text) return;
    const line: RepositoryRunOutputLineDto = { sequence: ++run.sequence, stream, text, timestamp: Date.now(), stepIndex };
    const lineBytes = Buffer.byteLength(text, 'utf8');
    while (run.output.length - run.outputStart >= MAX_OUTPUT_LINES || run.outputBytes + lineBytes > MAX_OUTPUT_BYTES) {
      const removed = run.output[run.outputStart++];
      if (removed) {
        const removedBytes = Buffer.byteLength(removed.text, 'utf8');
        run.outputBytes -= removedBytes;
        run.discardedOutputBytes += removedBytes;
      } else break;
    }
    if ((run.outputStart >= 1024 && run.outputStart >= run.output.length / 2) || run.discardedOutputBytes >= MAX_OUTPUT_BYTES) {
      run.output = run.output.slice(run.outputStart);
      run.outputStart = 0;
      run.discardedOutputBytes = 0;
    }
    run.output.push(line);
    run.outputBytes += lineBytes;
    run.pendingOutput.push(line);
    run.pendingOutputBytes += lineBytes;
    if (run.pendingOutput.length >= OUTPUT_BATCH_LINES || run.pendingOutputBytes >= OUTPUT_BATCH_BYTES) this.flushOutput(run);
    else if (!run.outputTimer) {
      run.outputTimer = setTimeout(() => this.flushOutput(run), 16);
      run.outputTimer.unref?.();
    }
  }

  private flushOutput(run: ActiveRun): void {
    if (run.outputTimer) clearTimeout(run.outputTimer);
    run.outputTimer = null;
    const lines = run.pendingOutput;
    run.pendingOutput = [];
    run.pendingOutputBytes = 0;
    if (lines.length === 1) this.broadcast({ type: 'output', runId: run.runId, line: lines[0] });
    else if (lines.length > 1) this.broadcast({ type: 'output-batch', runId: run.runId, lines });
  }

  private snapshot(run: ActiveRun): RepositoryRunStateDto {
    const {
      config: _config,
      child: _child,
      cancelled: _cancelled,
      outputBytes: _outputBytes,
      outputStart: _outputStart,
      discardedOutputBytes: _discardedOutputBytes,
      pendingOutput: _pendingOutput,
      pendingOutputBytes: _pendingOutputBytes,
      outputTimer: _outputTimer,
      sequence: _sequence,
      streamRemainders: _streamRemainders,
      streamLineOpen: _streamLineOpen,
      streamLastWasCarriageReturn: _streamLastWasCarriageReturn,
      streamSanitizers: _streamSanitizers,
      stopTimer: _stopTimer,
      forceStopTimer: _forceStopTimer,
      hardKillRequested: _hardKillRequested,
      resolveActiveStep: _resolveActiveStep,
      ...state
    } = run;
    return { ...state, output: state.output.slice(run.outputStart) };
  }

  private emitState(): void {
    if (this.activeRun) this.flushOutput(this.activeRun);
    this.broadcast({ type: 'state', state: this.getState() });
  }

  private broadcast(event: RepositoryRunEventDto): void {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
        window.webContents.send(IpcChannel.RepositoryRunEvent, event);
      }
    }
  }
}
