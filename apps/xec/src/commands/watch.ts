import type { ResolvedTarget } from '@xec-sh/ops';

import { z } from 'zod';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { prism } from '@xec-sh/kit';
import { Command } from 'commander';
import { FileWatcher } from '@xec-sh/loader';
import { validateOptions , getScriptLoader } from '@xec-sh/ops';
import { $, quoteForShell, withoutCancellation } from '@xec-sh/core';

import { variadicParts, positionalString } from '../utils/variadic.js';
import { ConfigAwareCommand, ConfigAwareOptions } from '../utils/command-base.js';
import { InteractiveHelpers, InteractiveOptions } from '../utils/interactive-helpers.js';

interface WatchOptions extends ConfigAwareOptions, InteractiveOptions {
  pattern?: string[];
  exclude?: string[];
  command?: string;
  task?: string;
  script?: string;
  debounce?: string;
  initial?: boolean;
  poll?: boolean;
  interval?: string;
}

interface WatchSession {
  target: ResolvedTarget;
  // Can be FileWatcher (local), ProcessPromise (SSH/Docker), or other watcher-like object
  watcher?: { close?(): void; kill?(signal?: string): void };
  lastRun?: Date;
  debounceTimer?: NodeJS.Timeout;
  executions?: Set<Promise<void>>;
  completion?: Promise<void>;
}

export class WatchCommand extends ConfigAwareCommand {
  private sessions: Map<string, WatchSession> = new Map();
  private running = true;

  constructor() {
    super({
      name: 'watch',
      configurationDefaults: true,
      description: 'Watch files for changes and execute commands',
      arguments: '<target> [paths...]',
      options: [
        {
          flags: '-p, --profile <profile>',
          description: 'Configuration profile to use',
        },
        {
          flags: '--command <command>',
          description: 'Command to execute on change',
        },
        {
          flags: '--task <task>',
          description: 'Task to run on change',
        },
        {
          flags: '--script <script>',
          description: 'Script file to execute on change',
        },
        {
          flags: '-d, --debounce <ms>',
          description: 'Debounce interval in milliseconds',
          defaultValue: '300',
        },
        {
          flags: '--initial',
          description: 'Run command immediately on start',
        },
        {
          flags: '--poll',
          description: 'Use polling instead of native watchers',
        },
        {
          flags: '--interval <ms>',
          description: 'Polling interval (when --poll is used)',
          defaultValue: '1000',
        },
        {
          flags: '--pattern <pattern>',
          description: 'File patterns to watch (can be used multiple times)',
          defaultValue: [],
          parser: (value: string, previous: string[] = []) => [...previous, value],
        },
        {
          flags: '--exclude <pattern>',
          description: 'Patterns to exclude (can be used multiple times)',
          defaultValue: [],
          parser: (value: string, previous: string[] = []) => [...previous, value],
        },
        {
          flags: '-i, --interactive',
          description: 'Interactive mode for configuring watch settings',
        },
      ],
      examples: [
        {
          command: 'xec watch local --interactive',
          description: 'Interactive mode to configure file watching',
        },
        {
          command: 'xec watch local "src/**/*.ts" --command "npm test"',
          description: 'Watch TypeScript files and run tests',
        },
        {
          command: 'xec watch hosts.dev /app --task deploy',
          description: 'Watch remote directory and run deploy task',
        },
        {
          command: 'xec watch containers.app /src --pattern "*.js" --command "npm run build"',
          description: 'Watch JavaScript files in container',
        },
        {
          command: 'xec watch pods.frontend /app --exclude "node_modules" --task reload',
          description: 'Watch pod files excluding node_modules',
        },
        {
          command: 'xec watch local "src/**/*.ts" --script ./scripts/build.js',
          description: 'Watch TypeScript files and run build script',
        },
      ],
      validateOptions: (options) => {
        const schema = z.object({
          profile: z.string().optional(),
          pattern: z.array(z.string()).optional(),
          exclude: z.array(z.string()).optional(),
          command: z.string().optional(),
          task: z.string().optional(),
          script: z.string().optional(),
          debounce: z.string().optional(),
          initial: z.boolean().optional(),
          poll: z.boolean().optional(),
          interval: z.string().optional(),
          interactive: z.boolean().optional(),
          verbose: z.boolean().optional(),
          quiet: z.boolean().optional(),
          dryRun: z.boolean().optional(),
        });
        validateOptions(options, schema);
      },
    });
  }

  protected override getCommandConfigKey(): string {
    return 'watch';
  }

  override async execute(args: any[]): Promise<void> {
    // The variadic positional arrives as one array, not spread — see on.ts.
    // Destructuring with rest handed FileWatcher an array nested in an array,
    // and every `watch <target> <path>` died on "paths[0] must be a string".
    const targetSpec = positionalString(args[0]);
    const paths: string[] = variadicParts(args[1]);
    const options = args[args.length - 1] as WatchOptions;

    // Handle interactive mode
    if (options.interactive) {
      await this.runInteractiveMode();
      return;
    }

    if (!targetSpec) {
      throw new Error('Target specification is required');
    }

    // Initialize configuration
    await this.initializeConfig(options);

    // Apply command defaults from config
    const defaults = this.getCommandDefaults();
    const mergedOptions = this.applyDefaults(options, defaults);
    if (!mergedOptions.command && !mergedOptions.task && !mergedOptions.script) {
      throw new Error('Either --command, --task, or --script must be specified');
    }

    // Resolve target
    const target = await this.resolveTarget(targetSpec);

    // Default paths if none provided
    const watchPaths = paths.length > 0 ? paths : ['.'];

    if (mergedOptions.dryRun) {
      this.log('[DRY RUN] Would watch:', 'info');
      this.log(`  Target: ${this.formatTargetDisplay(target)}`, 'info');
      this.log(`  Paths: ${watchPaths.join(', ')}`, 'info');
      if (mergedOptions.pattern) {
        this.log(`  Patterns: ${mergedOptions.pattern.join(', ')}`, 'info');
      }
      if (mergedOptions.exclude) {
        this.log(`  Exclude: ${mergedOptions.exclude.join(', ')}`, 'info');
      }
      const action = mergedOptions.command
        ? `command: ${mergedOptions.command}`
        : mergedOptions.task
          ? `task: ${mergedOptions.task}`
          : `script: ${mergedOptions.script}`;
      this.log(`  Action: ${action}`, 'info');
      return;
    }

    try {
      // Start watching
      await this.startWatching(target, watchPaths, mergedOptions);

      // Run initial command if requested
      if (mergedOptions.initial) {
        await this.executeAction(target, 'initial', mergedOptions);
      }

      // Keep process alive
      if (!mergedOptions.quiet) {
        this.log('Watching for changes. Press Ctrl+C to stop...', 'info');
      }

      await this.waitForCancellation(this.sessions.get(target.id)?.completion);
    } finally { await withoutCancellation(() => this.cleanupSessions()); }
  }

  private async startWatching(
    target: ResolvedTarget,
    paths: string[],
    options: WatchOptions
  ): Promise<void> {
    const sessionId = target.id;

    if (this.sessions.has(sessionId)) {
      throw new Error(`Already watching target: ${sessionId}`);
    }

    const targetDisplay = this.formatTargetDisplay(target);

    if (!options.quiet) {
      this.log(`Setting up watch on ${targetDisplay}...`, 'info');
    }

    try {
      let session: WatchSession;

      switch (target.type) {
        case 'local':
          session = await this.watchLocal(target, paths, options);
          break;
        case 'ssh':
          session = await this.watchSSH(target, paths, options);
          break;
        case 'docker':
          session = await this.watchDocker(target, paths, options);
          break;
        case 'kubernetes':
          session = await this.watchKubernetes(target, paths, options);
          break;
        default:
          throw new Error(`Watch not supported for target type: ${target.type}`);
      }

      session.executions = new Set();
      this.sessions.set(sessionId, session);

      if (!options.quiet) {
        this.log(`${prism.green('✓')} Watching ${targetDisplay} for changes`, 'success');
        this.log(`  Paths: ${paths.join(', ')}`, 'info');
        if (options.pattern) {
          this.log(`  Patterns: ${options.pattern.join(', ')}`, 'info');
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.log(`${prism.red('✗')} Failed to start watching: ${errorMessage}`, 'error');
      throw error;
    }
  }

  private async watchLocal(
    target: ResolvedTarget,
    paths: string[],
    options: WatchOptions
  ): Promise<WatchSession> {
    // fs.watch takes directories and files, not globs: handed "src/*.ts"
    // verbatim it dies on ENOENT while the success banner still prints. A
    // glob is split into its base directory (watched) and its final segment
    // (matched against basenames by shouldIgnoreFile, which already filters
    // that way for --pattern).
    const watchRoots: string[] = [];
    const globPatterns: string[] = [];
    for (const p of paths) {
      const magic = p.search(/[*?{[]/);
      if (magic === -1) {
        watchRoots.push(p);
        continue;
      }
      const lastSep = p.lastIndexOf('/', magic);
      watchRoots.push(lastSep === -1 ? '.' : p.slice(0, lastSep) || '/');
      const lastSegment = p.slice(p.lastIndexOf('/') + 1);
      if (lastSegment) globPatterns.push(lastSegment);
    }
    const localOptions: WatchOptions = globPatterns.length > 0
      ? { ...options, pattern: [...(options.pattern ?? []), ...globPatterns] }
      : options;

    // Create watcher using @xec-sh/loader's FileWatcher.
    // Watch all file types — pattern/exclude filtering is applied by
    // shouldIgnoreFile, not by the watcher's extension filter.
    // --poll was declared and consulted by nothing. It matters more than it
    // looks: fs.watch subscribes to the operating system, and a wedged
    // fseventsd leaves every watcher silent while still reporting success —
    // the watch appears to run and never fires. Polling stats instead, and
    // works on network filesystems too.
    const watcher = new FileWatcher([...new Set(watchRoots)], {
      debounce: parseInt(options.debounce || '300', 10),
      ignore: options.exclude || [],
      recursive: true,
      extensions: [],
      poll: options.poll === true,
      pollInterval: parseInt(options.interval || '1000', 10),
    });

    watcher.on('change', (event) => {
      if (this.shouldIgnoreFile(event.path, localOptions)) {
        return;
      }
      this.scheduleExecution(target, event.path, localOptions);
    });

    let rejectCompletion!: (error: Error) => void;
    const completion = new Promise<void>((_, reject) => { rejectCompletion = reject; });
    // Errors can arrive during setup or the initial action, before the command
    // begins awaiting completion. Retain the rejection for that await.
    void completion.catch(() => {});
    const ready = new Promise<void>((resolve, reject) => {
      watcher.once('ready', resolve);
      watcher.on('error', error => { reject(error); rejectCompletion(error); });
      watcher.once('close', () => {
        if (this.running) {
          const error = new Error('File watcher closed before the command stopped');
          reject(error);
          rejectCompletion(error);
        }
      });
    });
    watcher.start();
    await ready;

    return {
      target,
      watcher,
      completion,
    };
  }

  private async watchSSH(
    target: ResolvedTarget,
    paths: string[],
    options: WatchOptions
  ): Promise<WatchSession> {
    const sshEngine = await this.createTargetEngine(target);

    // Use inotifywait or similar on remote system
    const watchCommand = this.buildRemoteWatchCommand(paths, options);

    // Start watch process on remote
    const watchProcess = sshEngine.raw`${watchCommand}`.nothrow();

    // Process output
    watchProcess.child?.stdout?.on('data', (data: Buffer) => {
      const lines = data.toString().trim().split('\n');
      for (const line of lines) {
        if (line.trim()) {
          const filePath = this.parseWatchOutput(line);
          if (filePath && !this.shouldIgnoreFile(filePath, options)) {
            this.scheduleExecution(target, filePath, options);
          }
        }
      }
    });

    watchProcess.child?.stderr?.on('data', (data: Buffer) => {
      if (options.verbose) {
        this.log(`Watch stderr: ${data.toString().trim()}`, 'warn');
      }
    });

    return {
      target,
      watcher: watchProcess,
    };
  }

  private async watchDocker(
    target: ResolvedTarget,
    paths: string[],
    options: WatchOptions
  ): Promise<WatchSession> {
    const config = target.config as any;
    const container = config.container || target.name;

    // Use inotifywait inside container
    const watchCommand = this.buildRemoteWatchCommand(paths, options);

    // Start watch process in container
    // No quotes around the interpolation: the tag quotes it. The literal
    // pair used to land *inside* the argument, so `sh -c` received the whole
    // watch command as a single quoted word and answered "command not found".
    const watchProcess = $.local()`docker exec ${container} sh -c ${watchCommand}`.nothrow();

    // Process output
    if (watchProcess.child?.stdout) {
      watchProcess.child.stdout.on('data', (data: Buffer) => {
        const lines = data.toString().trim().split('\n');
        for (const line of lines) {
          if (line.trim()) {
            const filePath = this.parseWatchOutput(line);
            if (filePath && !this.shouldIgnoreFile(filePath, options)) {
              this.scheduleExecution(target, filePath, options);
            }
          }
        }
      });
    }

    return {
      target,
      watcher: watchProcess,
    };
  }

  private async watchKubernetes(
    target: ResolvedTarget,
    paths: string[],
    options: WatchOptions
  ): Promise<WatchSession> {
    const config = target.config as any;
    const namespace = config.namespace || 'default';
    const pod = config.pod || target.name;
    const containerFlag = config.container ? `-c ${config.container}` : '';

    // Use inotifywait inside pod
    const watchCommand = this.buildRemoteWatchCommand(paths, options);

    // Start watch process in pod
    const watchProcess = $.local()`kubectl exec -n ${namespace} ${containerFlag} ${pod} -- sh -c ${watchCommand}`.nothrow();

    // Process output
    if (watchProcess.child?.stdout) {
      watchProcess.child.stdout.on('data', (data: Buffer) => {
        const lines = data.toString().trim().split('\n');
        for (const line of lines) {
          if (line.trim()) {
            const filePath = this.parseWatchOutput(line);
            if (filePath && !this.shouldIgnoreFile(filePath, options)) {
              this.scheduleExecution(target, filePath, options);
            }
          }
        }
      });
    }

    return {
      target,
      watcher: watchProcess,
    };
  }

  /**
   * The shell program that reports changes from the far side.
   *
   * Every value the operator supplied is quoted. It was spliced in raw, so
   * a path or pattern containing a quote or a `;` ran whatever followed it
   * — on the *remote* host, with whatever credentials the target carries.
   *
   * @param paths - Directories to watch.
   * @param options - Patterns, exclusions and the poll interval.
   * @returns A single shell command to run on the target.
   */
  private buildRemoteWatchCommand(paths: string[], options: WatchOptions): string {
    const events = 'modify,create,delete,move';
    // 'posix': the far side of ssh, docker exec and kubectl exec is a
    // POSIX shell in every case this command supports.
    const quote = (value: string): string => quoteForShell(value, 'posix');
    const quoted = paths.map(quote).join(' ');
    const excludePatterns = options.exclude?.map(p => `--exclude ${quote(p)}`).join(' ') || '';

    // The interval the operator asked for, in whole seconds; `sleep` is not
    // required to accept a fraction. It was hardcoded to 1, so --interval
    // was accepted by the parser and had no effect on a remote target.
    const intervalMs = Math.max(100, parseInt(options.interval || '1000', 10) || 1000);
    const sleepSeconds = Math.max(1, Math.round(intervalMs / 1000));

    const inotifyCommand = options.pattern && options.pattern.length > 0
      ? `while true; do find ${quoted} \\( ${options.pattern.map(p => `-name ${quote(p)}`).join(' -o ')} \\) -print0 | xargs -0 inotifywait -e ${events} ${excludePatterns} --format '%w%f' 2>/dev/null || sleep ${sleepSeconds}; done`
      : `inotifywait -mr -e ${events} ${excludePatterns} --format '%w%f' ${quoted} 2>/dev/null`;

    // Fallback for a host without inotify-tools. `stat -c '%Y'` is GNU
    // only: on BSD and macOS it is `stat -f %m`, and the GNU form fails
    // silently there, so the loop compared two empty strings forever and
    // the watch never fired. Try both, in one subshell per file.
    const mtime = `stat -c '%Y' "$f" 2>/dev/null || stat -f '%m' "$f" 2>/dev/null`;
    // The echo below passes the quoted tokens as separate words rather than
    // inside a double-quoted string: the latter printed the quotes
    // themselves, so a change was reported in a file named `'/srv/app'`.
    const fallbackCommand = `
      last_mtime=""
      while true; do
        current_mtime=$(find ${quoted} -type f 2>/dev/null | while IFS= read -r f; do ${mtime}; done | sort -n | tail -1)
        if [ ! -z "$current_mtime" ] && [ "$current_mtime" != "$last_mtime" ]; then
          echo ${quoted} MODIFY
          last_mtime="$current_mtime"
        fi
        sleep ${sleepSeconds}
      done
    `.trim().replace(/\n\s*/g, ' ');

    return `command -v inotifywait >/dev/null 2>&1 && (${inotifyCommand}) || (${fallbackCommand})`;
  }

  private parseWatchOutput(line: string): string | undefined {
    // Parse inotifywait output or fallback format
    const trimmed = line.trim();
    if (!trimmed) return undefined;

    // Handle both inotifywait format and our fallback format
    const parts = trimmed.split(' ');
    if (parts.length > 0) {
      return parts[0];
    }
    return undefined;
  }

  private shouldIgnoreFile(filePath: string, options: WatchOptions): boolean {
    // Check if file matches patterns
    if (options.pattern && options.pattern.length > 0) {
      const basename = path.basename(filePath);
      const matches = options.pattern.some(pattern => {
        // Only * and ? are wildcards. Treat punctuation in filenames literally.
        const regex = pattern
          .replace(/[.+^$(){}|[\]\\]/g, '\\$&')
          .replace(/\*/g, '.*')
          .replace(/\?/g, '.');
        return new RegExp(`^${regex}$`, 'su').test(basename);
      });

      if (!matches) {
        return true;
      }
    }

    return false;
  }

  private scheduleExecution(
    target: ResolvedTarget,
    changedFile: string,
    options: WatchOptions
  ): void {
    const session = this.sessions.get(target.id);
    if (!session || !this.running) return;

    const debounceMs = parseInt(options.debounce || '300', 10);

    // Clear existing timer
    if (session.debounceTimer) {
      clearTimeout(session.debounceTimer);
    }

    // Schedule new execution
    session.debounceTimer = setTimeout(() => {
      if (!this.running) return;
      const execution = this.executeAction(target, changedFile, options);
      session.executions!.add(execution);
      void execution.finally(() => {
        session.executions!.delete(execution);
        session.lastRun = new Date();
      });
    }, debounceMs);
  }

  private async executeAction(
    target: ResolvedTarget,
    changedFile: string,
    options: WatchOptions
  ): Promise<void> {
    const targetDisplay = this.formatTargetDisplay(target);
    const timestamp = new Date().toLocaleTimeString();

    if (!options.quiet) {
      this.log(`\n[${timestamp}] Change detected: ${changedFile}`, 'info');
      this.startSpinner(`Executing on ${targetDisplay}...`);
    }

    try {
      const engine = await this.createTargetEngine(target);

      if (options.command) {
        // Execute command - use raw mode with string interpolation for shell commands
        const result = await engine.raw`${options.command}`.nothrow();

        if (!options.quiet) {
          this.stopSpinner();

          if (result.exitCode === 0) {
            this.log(`${prism.green('✓')} Command executed successfully`, 'success');

            if (result.stdout && options.verbose) {
              console.log(result.stdout.trim());
            }
          } else {
            throw new Error(`Command failed with exit code ${result.exitCode}`);
          }
        } else if (result.exitCode !== 0) {
          // In quiet mode, still throw error  
          throw new Error(`Command failed with exit code ${result.exitCode}`);
        }
      } else if (options.script) {
        // Execute script using ScriptLoader
        const scriptLoader = getScriptLoader({
          verbose: options.verbose,
          quiet: options.quiet,
        });

        const result = await scriptLoader.executeScript(options.script, {
          target,
          targetEngine: engine,
          context: {
            args: [],
            argv: [process.argv[0] || 'node', options.script],
            __filename: options.script,
            __dirname: path.dirname(options.script),
          },
          quiet: options.quiet,
        });

        if (!options.quiet) {
          this.stopSpinner();

          if (result.success) {
            this.log(`${prism.green('✓')} Script executed successfully`, 'success');
          } else {
            throw new Error(result.error?.message || 'Script execution failed');
          }
        } else if (!result.success) {
          // In quiet mode, still throw error
          throw new Error(result.error?.message || 'Script execution failed');
        }
      } else if (options.task && this.taskManager) {
        // Execute task
        const result = await this.taskManager.run(options.task, {}, {
          target: target.id
        });

        if (!options.quiet) {
          this.stopSpinner();

          if (result.success) {
            this.log(`${prism.green('✓')} Task '${options.task}' completed`, 'success');
          } else {
            throw new Error(result.error?.message || 'Task failed');
          }
        }
      }
    } catch (error) {
      if (!options.quiet) {
        this.stopSpinner();
      }

      const errorMessage = error instanceof Error ? error.message : String(error);
      this.log(`${prism.red('✗')} Execution failed: ${errorMessage}`, 'error');

      // Don't throw - continue watching
    }
  }

  private async cleanupSessions(): Promise<void> {
    this.running = false;
    this.log('\nStopping watchers...', 'info');

    const failures: unknown[] = [];
    for (const [sessionId, session] of Array.from(this.sessions.entries())) {
      try {
        if (session.debounceTimer) {
          clearTimeout(session.debounceTimer);
        }

        if (session.watcher) {
          if (typeof session.watcher.close === 'function') {
            await session.watcher.close();
          } else if (typeof session.watcher.kill === 'function') {
            session.watcher.kill();
          }
        }

        await Promise.all(session.executions ?? []);
        this.log(`Stopped watching ${sessionId}`, 'info');
      } catch (error) {
        failures.push(error);
        this.log(`Failed to cleanup ${sessionId}: ${error}`, 'error');
      }
    }

    this.sessions.clear();
    if (failures.length) throw new AggregateError(failures, 'Watcher cleanup failed');
  }

  private async runInteractiveMode(): Promise<void> {
    InteractiveHelpers.startInteractiveMode('Watch Configuration');

    try {
      // Step 1: Select target
      const target = await InteractiveHelpers.selectTarget({
        message: 'Select target to watch:',
        type: 'all',
        allowCustom: true,
      }) as ResolvedTarget;

      if (!target) {
        InteractiveHelpers.endInteractiveMode('Cancelled');
        return;
      }

      // Step 2: Configure watch paths
      const pathsInput = await InteractiveHelpers.inputText(
        'Enter paths to watch (comma-separated):',
        {
          placeholder: './src, ./config, ./app',
          initialValue: '.',
          validate: (value) => {
            if (!value?.trim()) {
              return 'At least one path is required';
            }
            return undefined;
          },
        }
      );

      if (!pathsInput) {
        InteractiveHelpers.endInteractiveMode('Cancelled');
        return;
      }

      const watchPaths = pathsInput.split(',').map(p => p.trim()).filter(Boolean);

      // Step 3: Configure patterns (optional)
      const usePatterns = await InteractiveHelpers.confirmAction(
        'Do you want to specify file patterns to watch?',
        false
      );

      let patterns: string[] | undefined;
      if (usePatterns) {
        const patternsInput = await InteractiveHelpers.inputText(
          'Enter file patterns (comma-separated):',
          {
            placeholder: '*.ts, *.js, *.json',
          }
        );

        if (patternsInput) {
          patterns = patternsInput.split(',').map(p => p.trim()).filter(Boolean);
        }
      }

      // Step 4: Configure exclude patterns (optional)
      const useExcludes = await InteractiveHelpers.confirmAction(
        'Do you want to exclude any patterns?',
        false
      );

      let excludes: string[] | undefined;
      if (useExcludes) {
        const excludesInput = await InteractiveHelpers.inputText(
          'Enter exclude patterns (comma-separated):',
          {
            placeholder: 'node_modules, .git, *.log',
          }
        );

        if (excludesInput) {
          excludes = excludesInput.split(',').map(p => p.trim()).filter(Boolean);
        }
      }

      // Step 5: Choose action type
      const actionType = await InteractiveHelpers.selectFromList(
        'What should run when files change?',
        ['command', 'task', 'script'],
        (type) => {
          switch (type) {
            case 'command': return '🔧 Execute a shell command';
            case 'task': return '📋 Run a configured task';
            case 'script': return '📜 Execute a script file';
            default: return type;
          }
        }
      );

      if (!actionType) {
        InteractiveHelpers.endInteractiveMode('Cancelled');
        return;
      }

      let command: string | undefined;
      let task: string | undefined;
      let script: string | undefined;

      if (actionType === 'command') {
        const commandInput = await InteractiveHelpers.inputText(
          'Enter command to execute on change:',
          {
            placeholder: 'npm test, npm run build, etc.',
            validate: (value) => {
              if (!value?.trim()) {
                return 'Command cannot be empty';
              }
              return undefined;
            },
          }
        );
        command = commandInput || undefined;

        if (!command) {
          InteractiveHelpers.endInteractiveMode('Cancelled');
          return;
        }
      } else if (actionType === 'script') {
        const scriptInput = await InteractiveHelpers.inputText(
          'Enter script file path:',
          {
            placeholder: './scripts/build.js, ./tasks/deploy.ts',
            validate: (value) => {
              if (!value?.trim()) {
                return 'Script path cannot be empty';
              }
              // Check if file exists
              if (!fs.existsSync(value.trim())) {
                return 'Script file not found';
              }
              return undefined;
            },
          }
        );
        script = scriptInput || undefined;

        if (!script) {
          InteractiveHelpers.endInteractiveMode('Cancelled');
          return;
        }
      } else {
        // Initialize config to get available tasks
        await this.initializeConfig({});
        const taskInfos = this.taskManager ? await this.taskManager.list() : [];
        const availableTasks = taskInfos.map(info => info.name);

        if (availableTasks.length === 0) {
          InteractiveHelpers.showWarning('No tasks found in configuration. You can still enter a task name.');
          const taskInput = await InteractiveHelpers.inputText(
            'Enter task name:',
            {
              placeholder: 'deploy, build, test',
              validate: (value) => {
                if (!value?.trim()) {
                  return 'Task name cannot be empty';
                }
                return undefined;
              },
            }
          );
          task = taskInput || undefined;
        } else {
          const selectedTask = await InteractiveHelpers.selectFromList(
            'Select task to run:',
            availableTasks,
            (taskName) => {
              const info = taskInfos.find(t => t.name === taskName);
              const description = info?.description ? ` - ${info.description}` : '';
              return `📋 ${taskName}${description}`;
            },
            true
          );

          if (!selectedTask) {
            InteractiveHelpers.endInteractiveMode('Cancelled');
            return;
          }

          if (typeof selectedTask === 'object') {
            const customTaskInput = await InteractiveHelpers.inputText(
              'Enter custom task name:',
              {
                validate: (value) => {
                  if (!value?.trim()) {
                    return 'Task name cannot be empty';
                  }
                  return undefined;
                },
              }
            );
            task = customTaskInput || undefined;
          } else {
            task = selectedTask;
          }
        }

        if (!task) {
          InteractiveHelpers.endInteractiveMode('Cancelled');
          return;
        }
      }

      // Step 6: Configure advanced options
      const configureAdvanced = await InteractiveHelpers.confirmAction(
        'Configure advanced options (debounce, polling, etc.)?',
        false
      );

      let debounce = '300';
      let poll = false;
      let interval = '1000';
      let initial = false;

      if (configureAdvanced) {
        const debounceInput = await InteractiveHelpers.inputText(
          'Debounce interval (ms):',
          {
            initialValue: '300',
            validate: (value) => {
              if (!value) return 'Value is required';
              const num = parseInt(value, 10);
              if (isNaN(num) || num < 0) {
                return 'Must be a positive number';
              }
              return undefined;
            },
          }
        );

        if (debounceInput) {
          debounce = debounceInput;
        }

        poll = await InteractiveHelpers.confirmAction(
          'Use polling instead of native file watchers?',
          false
        );

        if (poll) {
          const intervalInput = await InteractiveHelpers.inputText(
            'Polling interval (ms):',
            {
              initialValue: '1000',
              validate: (value) => {
                if (!value) return 'Value is required';
                const num = parseInt(value, 10);
                if (isNaN(num) || num < 100) {
                  return 'Must be at least 100ms';
                }
                return undefined;
              },
            }
          );

          if (intervalInput) {
            interval = intervalInput;
          }
        }

        initial = await InteractiveHelpers.confirmAction(
          'Run action immediately on start?',
          false
        );
      }

      // Step 7: Show summary and confirm
      InteractiveHelpers.showInfo('\nWatch Configuration Summary:');
      console.log(`  Target: ${InteractiveHelpers.getTargetIcon(target.type)} ${target.id}`);
      console.log(`  Paths: ${watchPaths.join(', ')}`);
      if (patterns) {
        console.log(`  Patterns: ${patterns.join(', ')}`);
      }
      if (excludes) {
        console.log(`  Exclude: ${excludes.join(', ')}`);
      }
      if (command) {
        console.log(`  Command: ${command}`);
      }
      if (task) {
        console.log(`  Task: ${task}`);
      }
      if (script) {
        console.log(`  Script: ${script}`);
      }
      console.log(`  Debounce: ${debounce}ms`);
      if (poll) {
        console.log(`  Polling: ${interval}ms`);
      }
      if (initial) {
        console.log(`  Initial run: Yes`);
      }
      console.log('');

      const proceed = await InteractiveHelpers.confirmAction(
        'Start watching with these settings?',
        true
      );

      if (!proceed) {
        InteractiveHelpers.endInteractiveMode('Cancelled');
        return;
      }

      InteractiveHelpers.endInteractiveMode('Starting watch...');

      // Build options object
      const watchOptions: WatchOptions = {
        pattern: patterns,
        exclude: excludes,
        command,
        task,
        script,
        debounce,
        initial,
        poll,
        interval,
        quiet: false,
        verbose: false,
        dryRun: false,
      };

      // Initialize configuration if not already done
      if (!this.taskManager) {
        await this.initializeConfig(watchOptions);
      }

      // Apply command defaults from config
      const defaults = this.getCommandDefaults();
      const mergedOptions = this.applyDefaults(watchOptions, defaults);

      try {
        // Start watching
        await this.startWatching(target, watchPaths, mergedOptions);

        // Run initial command if requested
        if (mergedOptions.initial) {
          await this.executeAction(target, 'initial', mergedOptions);
        }

        // Keep process alive
        console.log('\n' + prism.green('✓') + ` Watching ${InteractiveHelpers.getTargetIcon(target.type)} ${target.id} for changes...`);
        console.log(prism.gray('Press Ctrl+C to stop watching'));

        await this.waitForCancellation(this.sessions.get(target.id)?.completion);
      } finally { await withoutCancellation(() => this.cleanupSessions()); }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      InteractiveHelpers.showError(`Configuration failed: ${errorMessage}`);
      InteractiveHelpers.endInteractiveMode('Failed');
      throw error;
    }
  }
}

export default function registerCommand(program: Command): void {
  const cmd = new WatchCommand();
  program.addCommand(cmd.create());
}
