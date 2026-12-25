import { BUTTON_STYLE, el, PANEL_STYLE } from '@open-northland/client-shell/overlay';
import type { EditorCamera } from './camera.js';
import { type DirectoryHandle, writableDirectoryPicker } from './pack/handles.js';
import { PackFolder } from './pack/pack-folder.js';
import { rememberedFolder, rememberFolder } from './pack/remembered-folder.js';
import { loadPackRules } from './rules/pack-rules.js';
import { spriteUses } from './rules/uses.js';
import type { Box } from './view/raster.js';
import { parseTarget } from './workspace/target-url.js';
import { type Pack, Workspace } from './workspace/workspace.js';

/**
 * The `?sprite` entry: a developer editor of the sprite libraries in an unpacked data pack. It reads and
 * writes a folder the person picks; nothing the game serves is read or changed.
 */
export async function renderSpriteEditor(canvas: HTMLCanvasElement, params: URLSearchParams): Promise<void> {
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none';
  const target = parseTarget(params);
  const pack = await askForPack();
  const workspace = new Workspace(canvas, pack);
  window.__spriteEditor = { probe: () => workspace.probe };
  const { uses, libraries } = pack;
  // Without a target the first settler opens, the kind edited most.
  const usual = [...uses].find(([, own]) => own[0]?.kind === 'people')?.[0];
  const first = target?.library ?? libraries.find((path) => path.toLowerCase() === usual) ?? libraries[0];
  if (first !== undefined) await workspace.open(first, target ?? {});
}

declare global {
  interface Window {
    __spriteEditor?: {
      readonly probe: () => { readonly camera: EditorCamera; readonly frame: Box | null };
    };
  }
}

/** Show the opening card until a pack is read. */
function askForPack(): Promise<Pack> {
  const card = el(
    'div',
    `${PANEL_STYLE};right:auto;left:50%;top:18vh;width:440px;transform:translateX(-50%)`,
  );
  card.dataset.part = 'opening';
  const status = el('div', 'margin-top:10px;white-space:pre-wrap');
  status.setAttribute('role', 'status');
  const actions = el('div', 'display:flex;flex-wrap:wrap;gap:8px;margin-top:12px');
  card.append(
    el('div', 'font-weight:700;font-size:15px;margin-bottom:6px', 'Sprite editor'),
    el(
      'div',
      '',
      'Edits the sprite libraries (.bmd) of an unpacked data pack: the folder holding "base" and manifest.json. Saving rewrites the libraries you changed in that folder.',
    ),
    actions,
    status,
  );
  document.body.append(card);

  return new Promise((resolve) => {
    const open = async (handle: DirectoryHandle): Promise<void> => {
      status.textContent = `Reading "${handle.name}"…`;
      try {
        const pack = await readPack(handle);
        if ('problem' in pack) {
          status.textContent = pack.problem;
          return;
        }
        // Losing the shortcut to the folder costs a click next time, no more.
        await rememberFolder(handle).catch(() => undefined);
        card.remove();
        resolve(pack);
      } catch (err) {
        status.textContent = `The folder could not be read: ${err instanceof Error ? err.message : String(err)}`;
      }
    };
    const offer = (label: string, act: () => Promise<void>): void => {
      const button = el('button', BUTTON_STYLE, label);
      button.addEventListener('click', () => {
        button.disabled = true;
        void act().finally(() => {
          button.disabled = false;
        });
      });
      actions.append(button);
    };

    void rememberedFolder()
      .catch(() => null)
      .then(async (last) => {
        if (last !== null) {
          const state = (await last.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
          if (state === 'granted') await open(last);
          if (!card.isConnected) return;
          offer(`Open "${last.name}" again`, async () => {
            const granted = (await last.requestPermission?.({ mode: 'readwrite' })) ?? 'granted';
            if (granted === 'granted') await open(last);
            else status.textContent = 'The browser needs your permission to read and write the folder.';
          });
        }
        const picker = writableDirectoryPicker();
        if (picker !== undefined) {
          offer('Pick a pack folder', async () => {
            const picked = await picker().catch((err: unknown) => {
              // Closing the picker is no failure.
              if (!(err instanceof DOMException && err.name === 'AbortError'))
                status.textContent = err instanceof Error ? err.message : String(err);
              return null;
            });
            if (picked !== null) await open(picked);
          });
        } else {
          status.textContent = window.isSecureContext
            ? 'This browser cannot write into a folder. Open the page in Chrome or Edge.'
            : 'A folder can be picked only on localhost or over https.';
        }
      });
  });
}

async function readPack(handle: DirectoryHandle): Promise<Pack | { readonly problem: string }> {
  const folder = await PackFolder.open(handle);
  if ('problem' in folder) return folder;
  const [rules, libraries, loosePalettes] = await Promise.all([
    loadPackRules((path) => folder.read(path)),
    folder.libraries(),
    folder.loosePalettes(),
  ]);
  if (libraries.length === 0) return { problem: `"${handle.name}" holds no sprite library (.bmd).` };
  return { folder, rules, uses: spriteUses(rules), libraries, loosePalettes };
}
