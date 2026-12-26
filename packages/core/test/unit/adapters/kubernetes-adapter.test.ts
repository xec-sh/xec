import { vi } from 'vitest';

import { ExecutionError } from '../../../src/core/error.js';
import { LocalAdapter } from '../../../src/adapters/local/index.js';
import { KubernetesAdapter } from '../../../src/adapters/kubernetes/index.js';

describe('KubernetesAdapter Simple Unit Tests', () => {
  describe('constructor', () => {
    it('should create adapter with default config', () => {
      const adapter = new KubernetesAdapter();
      expect(adapter.name).toBe('kubernetes');
    });

    it('should create adapter with custom config', () => {
      const adapter = new KubernetesAdapter({
        namespace: 'custom-ns',
        context: 'custom-context',
        kubeconfig: '/custom/path',
        kubectlPath: '/custom/kubectl'
      });
      expect(adapter.name).toBe('kubernetes');
    });
  });

  describe('getPodFromSelector', () => {
    it.each([
      ['worker-1\n', 'worker-1'],
      ['  \n', null],
    ])('maps kubectl output %j to a pod or null', async (stdout, expected) => {
      const adapter = new KubernetesAdapter({ namespace: 'test-ns' });
      const execute = vi.spyOn(adapter, 'executeKubectl').mockResolvedValue({ stdout, stderr: '', exitCode: 0 });
      await expect(adapter.getPodFromSelector('app=test')).resolves.toBe(expected);
      expect(execute).toHaveBeenCalledExactlyOnceWith([
        'get', 'pods', '-o', 'jsonpath={.items[0].metadata.name}', '-n', 'test-ns', '-l', 'app=test',
      ]);
    });

    it('returns null on a failed lookup', async () => {
      const adapter = new KubernetesAdapter();
      vi.spyOn(adapter, 'executeKubectl').mockRejectedValue(new Error('kubectl unavailable'));
      await expect(adapter.getPodFromSelector('app=test', 'default')).resolves.toBeNull();
    });
  });

  describe('execute error handling', () => {
    it('should throw error when pod is not specified', async () => {
      const adapter = new KubernetesAdapter();

      await expect(adapter.execute({
        command: 'echo',
        args: ['test'],
        adapterOptions: {
          type: 'kubernetes'
          // Missing pod
        } as any
      })).rejects.toThrow(ExecutionError);
    });

    it('should require pod parameter', async () => {
      const adapter = new KubernetesAdapter();

      try {
        await adapter.execute({
          command: 'ls',
          adapterOptions: {
            type: 'kubernetes'
          } as any
        });
        expect.fail('Should have thrown error');
      } catch (error) {
        expect(error).toBeInstanceOf(ExecutionError);
        expect((error as ExecutionError).message).toContain('Pod name or selector is required');
      }
    });
  });

  describe('new features', () => {
    it('should create port forward', async () => {
      const adapter = new KubernetesAdapter({
        namespace: 'test-ns'
      });

      const portForward = await adapter.portForward('test-pod', 8080, 80, {
        namespace: 'test-ns'
      });

      expect(portForward).toBeDefined();
      expect(portForward.localPort).toBe(8080);
      expect(portForward.remotePort).toBe(80);
      expect(portForward.isOpen).toBe(false);
    });

    it('should create port forward with dynamic port', async () => {
      const adapter = new KubernetesAdapter();

      const portForward = await adapter.portForward('test-pod', 0, 80, {
        namespace: 'default',
        dynamicLocalPort: true
      });

      expect(portForward).toBeDefined();
      expect(portForward.localPort).toBe(0); // Dynamic port starts at 0
      expect(portForward.remotePort).toBe(80);
      expect(portForward.isOpen).toBe(false);
    });

    it('passes the log flags to the local adapter and reports a failed stream', async () => {
      const adapter = new KubernetesAdapter({ kubectlPath: 'fixture-kubectl' });
      const execute = vi.spyOn(LocalAdapter.prototype, 'execute').mockRejectedValue(new Error('log stream unavailable'));
      try {
        const stream = await adapter.streamLogs('test-pod', vi.fn(), {
          namespace: 'default', container: 'nginx', follow: true, tail: 100, timestamps: true,
        });
        await expect(stream.completion).rejects.toThrow('log stream unavailable');
        expect(execute).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          command: 'fixture-kubectl',
          shell: false,
          args: ['logs', '-n', 'default', '-c', 'nginx', '-f', '--tail', '100', '--timestamps', 'test-pod'],
        }));
        expect(typeof stream.stop).toBe('function');
      } finally {
        execute.mockRestore();
        await adapter.dispose();
      }
    });
  });

  describe('executeKubectl', () => {
    it('should handle missing kubectl gracefully', async () => {
      const adapter = new KubernetesAdapter({
        kubectlPath: '/nonexistent/kubectl'
      });

      await expect(adapter.executeKubectl(['version', '--client'])).rejects.toThrow();
    });
  });

  describe('isPodReady', () => {
    it('should return false when kubectl is not available', async () => {
      const adapter = new KubernetesAdapter({
        kubectlPath: '/nonexistent/kubectl'
      });

      const result = await adapter.isPodReady('test-pod', 'default');
      expect(result).toBe(false);
    });
  });

  describe('isAvailable', () => {
    it('should check kubectl availability', async () => {
      const adapter = new KubernetesAdapter();

      const execute = vi.spyOn(adapter, 'executeKubectl').mockResolvedValue({ stdout: '', stderr: '', exitCode: 0 });
      await expect(adapter.isAvailable()).resolves.toBe(true);
      expect(execute.mock.calls.map(([args]) => args)).toEqual([['version', '--client'], ['get', 'ns']]);
    });

    it('should return false with invalid kubectl path', async () => {
      const adapter = new KubernetesAdapter({
        kubectlPath: '/nonexistent/kubectl'
      });

      const available = await adapter.isAvailable();
      expect(available).toBe(false);
    });
  });

  describe('dispose', () => {
    it('should clean up resources', async () => {
      const adapter = new KubernetesAdapter();

      // Create a port forward
      const pf = await adapter.portForward('test-pod', 8080, 80);

      // Add to internal set
      (adapter as any).portForwards = new Set([pf]);

      // Dispose should not throw
      await expect(adapter.dispose()).resolves.toBeUndefined();
    });

    it('should handle dispose when no resources', async () => {
      const adapter = new KubernetesAdapter();

      // Dispose should not throw even with no resources
      await expect(adapter.dispose()).resolves.toBeUndefined();
    });
  });

  describe('copyFiles', () => {
    it('should handle file copy parameters', async () => {
      const adapter = new KubernetesAdapter();

      const execute = vi.spyOn(adapter, 'executeKubectl').mockResolvedValue({ stdout: '', stderr: '', exitCode: 0 });
      const options = { namespace: 'default', container: 'app', direction: 'to' } as const;
      await adapter.copyFiles('/local/file.txt', 'test-pod:/remote/file.txt', options);
      expect(execute).toHaveBeenCalledExactlyOnceWith(
        ['cp', '-n', 'default', '-c', 'app', '/local/file.txt', 'test-pod:/remote/file.txt'],
        { ...options, throwOnNonZeroExit: true }
      );
    });
  });
});
