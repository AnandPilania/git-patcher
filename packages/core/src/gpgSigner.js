import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export async function signText(text, { keyId = null } = {}) {
  const args = ['--batch', '--yes', '--armor', '--detach-sign'];
  if (keyId) args.push('--local-user', keyId);

  return new Promise((resolve, reject) => {
    const child = execFile(
      'gpg',
      args,
      { encoding: 'utf8', maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(`GPG signing failed: ${stderr || err.message}`));
          return;
        }
        resolve(stdout);
      }
    );
    child.stdin.write(text);
    child.stdin.end();
  });
}

export async function verifyText(text, signature) {
  const os = await import('node:os');
  const fs = await import('node:fs/promises');
  const path = await import('node:path');

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gitpatcher-gpg-'));
  const sigPath = path.join(tmpDir, 'sig.asc');
  const dataPath = path.join(tmpDir, 'data.txt');

  try {
    await fs.writeFile(sigPath, signature, 'utf8');
    await fs.writeFile(dataPath, text, 'utf8');

    const combined = await new Promise((resolve) => {
      execFile(
        'gpg',
        ['--batch', '--status-fd', '1', '--verify', sigPath, dataPath],
        { encoding: 'utf8', maxBuffer: 1024 * 1024 },
        (err, stdout, stderr) => {
          resolve((stdout || '') + (stderr || ''));
        }
      );
    });

    const keyIdMatch = combined.match(/GOODSIG ([0-9A-F]+)/);
    const uidMatch = combined.match(/GOODSIG [0-9A-F]+ (.+)$/m);

    return {
      valid: /GOODSIG/.test(combined),
      signerKeyId: keyIdMatch ? keyIdMatch[1] : null,
      signerUid: uidMatch ? uidMatch[1] : null,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

export async function isGpgAvailable() {
  try {
    await execFileAsync('gpg', ['--version'], { encoding: 'utf8' });
    return true;
  } catch {
    return false;
  }
}
