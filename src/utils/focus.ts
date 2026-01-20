import { execFileSync, spawnSync } from 'node:child_process';

/**
 * Sanitize a string for safe use in AppleScript.
 * Escapes backslashes, double quotes, and control characters to prevent injection.
 * @internal
 */
export function sanitizeForAppleScript(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

/**
 * Validate TTY path format.
 * Only allows paths like /dev/ttys000, /dev/pts/0, etc.
 * @internal
 */
export function isValidTtyPath(tty: string): boolean {
  return /^\/dev\/(ttys?\d+|pts\/\d+)$/.test(tty);
}

// ==================== macOS (AppleScript) ====================

function executeAppleScript(script: string): boolean {
  try {
    const result = execFileSync('osascript', ['-e', script], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    return result === 'true';
  } catch {
    return false;
  }
}

function buildITerm2Script(tty: string): string {
  const safeTty = sanitizeForAppleScript(tty);
  return `
tell application "iTerm2"
  repeat with aWindow in windows
    repeat with aTab in tabs of aWindow
      repeat with aSession in sessions of aTab
        if tty of aSession is "${safeTty}" then
          select aSession
          select aTab
          tell aWindow to select
          activate
          return true
        end if
      end repeat
    end repeat
  end repeat
  return false
end tell
`;
}

function buildTerminalAppScript(tty: string): string {
  const safeTty = sanitizeForAppleScript(tty);
  return `
tell application "Terminal"
  repeat with aWindow in windows
    repeat with aTab in tabs of aWindow
      if tty of aTab is "${safeTty}" then
        set selected of aTab to true
        set index of aWindow to 1
        activate
        return true
      end if
    end repeat
  end repeat
  return false
end tell
`;
}

function buildGhosttyScript(): string {
  return `
tell application "Ghostty"
  activate
end tell
return true
`;
}

function focusITerm2(tty: string): boolean {
  return executeAppleScript(buildITerm2Script(tty));
}

function focusTerminalApp(tty: string): boolean {
  return executeAppleScript(buildTerminalAppScript(tty));
}

function focusGhostty(): boolean {
  return executeAppleScript(buildGhosttyScript());
}

// ==================== Linux (xdotool/wmctrl) ====================

/**
 * Check if a command is available in PATH
 */
function commandExists(cmd: string): boolean {
  const result = spawnSync('which', [cmd], { encoding: 'utf-8' });
  return result.status === 0;
}

/**
 * Get the PID of the process using the given TTY
 */
function getPidFromTty(tty: string): number | null {
  try {
    // Use ps to find process on the given TTY
    const result = execFileSync('ps', ['-t', tty.replace('/dev/', ''), '-o', 'pid='], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();

    const pids = result
      .split('\n')
      .map((p) => parseInt(p.trim(), 10))
      .filter((p) => !Number.isNaN(p));
    return pids.length > 0 ? pids[0] : null;
  } catch {
    return null;
  }
}

/**
 * Get window ID from PID using xdotool
 */
function getWindowIdFromPid(pid: number): string | null {
  try {
    const result = execFileSync('xdotool', ['search', '--pid', pid.toString()], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();

    const windowIds = result.split('\n').filter((id) => id.length > 0);
    return windowIds.length > 0 ? windowIds[0] : null;
  } catch {
    return null;
  }
}

/**
 * Focus window using xdotool
 */
function focusWithXdotool(tty: string): boolean {
  if (!commandExists('xdotool')) {
    return false;
  }

  const pid = getPidFromTty(tty);
  if (!pid) {
    return false;
  }

  const windowId = getWindowIdFromPid(pid);
  if (!windowId) {
    return false;
  }

  try {
    execFileSync('xdotool', ['windowactivate', windowId], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Focus window using wmctrl
 */
function focusWithWmctrl(tty: string): boolean {
  if (!commandExists('wmctrl')) {
    return false;
  }

  const pid = getPidFromTty(tty);
  if (!pid) {
    return false;
  }

  try {
    // List all windows and find one matching the PID
    const result = execFileSync('wmctrl', ['-lp'], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();

    for (const line of result.split('\n')) {
      const parts = line.split(/\s+/);
      if (parts.length >= 3) {
        const windowId = parts[0];
        const windowPid = parseInt(parts[2], 10);
        if (windowPid === pid) {
          execFileSync('wmctrl', ['-i', '-a', windowId], {
            encoding: 'utf-8',
            stdio: ['pipe', 'pipe', 'pipe'],
          });
          return true;
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}

// ==================== WSL Specific ====================

/**
 * Check if running in WSL environment
 */
export function isWSL(): boolean {
  try {
    const result = execFileSync('uname', ['-r'], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    })
      .trim()
      .toLowerCase();
    return result.includes('microsoft') || result.includes('wsl');
  } catch {
    return false;
  }
}

/**
 * In WSL, try to focus Windows Terminal using PowerShell
 * Note: This has limited capability - it can only bring Windows Terminal to front
 */
function focusWindowsTerminal(): boolean {
  try {
    // Use PowerShell to activate Windows Terminal
    const script = `
      Add-Type -AssemblyName Microsoft.VisualBasic
      $wt = Get-Process -Name WindowsTerminal -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($wt) {
        [Microsoft.VisualBasic.Interaction]::AppActivate($wt.Id)
        Write-Output "true"
      } else {
        Write-Output "false"
      }
    `;
    const result = execFileSync('powershell.exe', ['-Command', script], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    return result === 'true' || result.includes('True');
  } catch {
    return false;
  }
}

// ==================== Platform Detection ====================

export function isMacOS(): boolean {
  return process.platform === 'darwin';
}

export function isLinux(): boolean {
  return process.platform === 'linux';
}

// ==================== Main Focus Function ====================

export function focusSession(tty: string): boolean {
  if (!isValidTtyPath(tty)) return false;

  if (isMacOS()) {
    // macOS: Try each terminal in order (use the first one that succeeds)
    const focusStrategies = [
      () => focusITerm2(tty),
      () => focusTerminalApp(tty),
      () => focusGhostty(),
    ];
    return focusStrategies.some((tryFocus) => tryFocus());
  }

  if (isLinux()) {
    // Check if running in WSL
    if (isWSL()) {
      // WSL: Try to focus Windows Terminal (limited support)
      return focusWindowsTerminal();
    }

    // Native Linux: Try xdotool, then wmctrl
    const focusStrategies = [() => focusWithXdotool(tty), () => focusWithWmctrl(tty)];
    return focusStrategies.some((tryFocus) => tryFocus());
  }

  return false;
}

export function getSupportedTerminals(): string[] {
  if (isMacOS()) {
    return ['iTerm2', 'Terminal.app', 'Ghostty'];
  }

  if (isLinux()) {
    if (isWSL()) {
      return ['Windows Terminal (limited)'];
    }

    const supported: string[] = [];
    if (commandExists('xdotool')) {
      supported.push('Any X11 terminal (via xdotool)');
    }
    if (commandExists('wmctrl')) {
      supported.push('Any X11 terminal (via wmctrl)');
    }
    if (supported.length === 0) {
      supported.push('None (install xdotool or wmctrl for focus support)');
    }
    return supported;
  }

  return [];
}
