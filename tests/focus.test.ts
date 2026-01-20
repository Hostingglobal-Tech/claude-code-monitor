import { afterEach, describe, expect, it } from 'vitest';
import {
  focusSession,
  getSupportedTerminals,
  isMacOS,
  isLinux,
  isWSL,
  isValidTtyPath,
  sanitizeForAppleScript,
} from '../src/utils/focus.js';

describe('focus', () => {
  describe('sanitizeForAppleScript', () => {
    it('should escape backslashes', () => {
      expect(sanitizeForAppleScript('path\\to\\file')).toBe('path\\\\to\\\\file');
    });

    it('should escape double quotes', () => {
      expect(sanitizeForAppleScript('say "hello"')).toBe('say \\"hello\\"');
    });

    it('should escape newlines', () => {
      expect(sanitizeForAppleScript('line1\nline2')).toBe('line1\\nline2');
    });

    it('should escape carriage returns', () => {
      expect(sanitizeForAppleScript('line1\rline2')).toBe('line1\\rline2');
    });

    it('should escape tabs', () => {
      expect(sanitizeForAppleScript('col1\tcol2')).toBe('col1\\tcol2');
    });

    it('should handle multiple escape sequences', () => {
      expect(sanitizeForAppleScript('path\\with"quotes\nand\ttabs')).toBe(
        'path\\\\with\\"quotes\\nand\\ttabs'
      );
    });

    it('should return empty string unchanged', () => {
      expect(sanitizeForAppleScript('')).toBe('');
    });

    it('should return safe string unchanged', () => {
      expect(sanitizeForAppleScript('/dev/ttys001')).toBe('/dev/ttys001');
    });
  });

  describe('isValidTtyPath', () => {
    it('should accept valid macOS tty paths', () => {
      expect(isValidTtyPath('/dev/ttys000')).toBe(true);
      expect(isValidTtyPath('/dev/ttys001')).toBe(true);
      expect(isValidTtyPath('/dev/ttys123')).toBe(true);
      expect(isValidTtyPath('/dev/tty0')).toBe(true);
      expect(isValidTtyPath('/dev/tty99')).toBe(true);
    });

    it('should accept valid Linux pts paths', () => {
      expect(isValidTtyPath('/dev/pts/0')).toBe(true);
      expect(isValidTtyPath('/dev/pts/1')).toBe(true);
      expect(isValidTtyPath('/dev/pts/99')).toBe(true);
    });

    it('should reject invalid paths', () => {
      expect(isValidTtyPath('')).toBe(false);
      expect(isValidTtyPath('/dev/null')).toBe(false);
      expect(isValidTtyPath('/dev/tty')).toBe(false);
      expect(isValidTtyPath('/tmp/tty')).toBe(false);
      expect(isValidTtyPath('/dev/ttys')).toBe(false);
      expect(isValidTtyPath('/dev/pts/')).toBe(false);
      expect(isValidTtyPath('ttys001')).toBe(false);
    });

    it('should reject paths with injection attempts', () => {
      expect(isValidTtyPath('/dev/ttys001"; rm -rf /')).toBe(false);
      expect(isValidTtyPath('/dev/ttys001\n/dev/ttys002')).toBe(false);
      expect(isValidTtyPath('/dev/pts/0; echo pwned')).toBe(false);
    });
  });

  describe('isMacOS', () => {
    it('should return boolean based on platform', () => {
      const result = isMacOS();
      expect(typeof result).toBe('boolean');
      // On macOS, should return true
      if (process.platform === 'darwin') {
        expect(result).toBe(true);
      } else {
        expect(result).toBe(false);
      }
    });
  });

  describe('getSupportedTerminals', () => {
    it('should return array of supported terminal names', () => {
      const terminals = getSupportedTerminals();
      expect(Array.isArray(terminals)).toBe(true);
      // Platform-specific assertions
      if (isMacOS()) {
        expect(terminals).toContain('iTerm2');
        expect(terminals).toContain('Terminal.app');
        expect(terminals).toContain('Ghostty');
      } else if (isLinux()) {
        // Linux returns at least one entry (either tool-based or "None" message)
        expect(terminals.length).toBeGreaterThanOrEqual(1);
      }
    });

    it('should return appropriate number of terminals for platform', () => {
      const terminals = getSupportedTerminals();
      if (isMacOS()) {
        expect(terminals).toHaveLength(3);
      } else if (isLinux()) {
        // Linux can have 0-2 tool-based entries, or 1 "None" entry, or 1 WSL entry
        expect(terminals.length).toBeGreaterThanOrEqual(1);
      }
    });
  });

  describe('focusSession', () => {
    it('should return false for invalid tty path', () => {
      // Invalid paths should return false on any platform
      expect(focusSession('/invalid/path')).toBe(false);
      expect(focusSession('')).toBe(false);
    });

    it('should handle valid tty path gracefully', () => {
      // On any platform, valid tty path should not throw
      // (may return false if terminal cannot be focused)
      const result = focusSession('/dev/pts/0');
      expect(typeof result).toBe('boolean');
    });
  });

  describe('isLinux', () => {
    it('should return boolean based on platform', () => {
      const result = isLinux();
      expect(typeof result).toBe('boolean');
      if (process.platform === 'linux') {
        expect(result).toBe(true);
      } else {
        expect(result).toBe(false);
      }
    });
  });

  describe('isWSL', () => {
    it('should return boolean', () => {
      const result = isWSL();
      expect(typeof result).toBe('boolean');
    });
  });
});
