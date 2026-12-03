import {open} from 'node:fs/promises';
import {basename, dirname, join} from 'node:path';

const resources = '/Applications/ChatGPT.app/Contents/Resources';

export async function openDesktopWebview() {
 const override = process.env.CODEX_DESKTOP_ASAR;
 const paths = override
  ? [override, ...(basename(override) === 'app.asar' ? [join(dirname(override), 'webview.asar')] : [])]
  : [join(resources, 'webview.asar'), join(resources, 'app.asar')];
 let found = false;
 for (const path of paths) {
  const file = await open(path).catch(error => {
   if (error.code !== 'ENOENT') throw error;
   return null;
  });
  if (!file) continue;
  found = true;
  async function readBytes(size, offset) {
   const bytes = Buffer.alloc(size);
   const {bytesRead} = await file.read(bytes, 0, size, offset);
   if (bytesRead !== size) throw Error('Truncated ASAR content in ' + path);
   return bytes;
  }
  try {
   const header = await readBytes(16, 0);
   const base = 8 + header.readUInt32LE(4);
   const contents = JSON.parse((await readBytes(header.readUInt32LE(12), 16)).toString());
   const webview = contents.files.webview?.files;
   if (webview) {
    return {
     webview,
     read: entry => readBytes(entry.size, base + Number(entry.offset)),
     close: () => file.close(),
    };
   }
  } catch (error) {
   await file.close();
   throw error;
  }
  await file.close();
 }
 if (found || override) throw Error('No desktop webview found in ' + paths.join(' or '));
 return null;
}

export function hasRspackRuntime(assets) {
 return Object.keys(assets).some(name => /^348410\.[0-9a-f]+\.js$/.test(name));
}
