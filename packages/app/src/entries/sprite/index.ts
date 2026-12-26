import { BUTTON_STYLE, el, PANEL_STYLE } from '@open-northland/client-shell/overlay';
import { CLIP_SPRITES_DIR } from '@open-northland/data';
import type { EditorCamera } from './camera.js';
import { onFolderDrop, takesDroppedFolders } from './pack/dropped-folder.js';
import { BASE, PackFolder, type PackSource } from './pack/pack-folder.js';
import { rememberedFolder, rememberFolder } from './pack/remembered-folder.js';
import { loadPackRules, PACK_INI_FILES } from './rules/pack-rules.js';
import { spriteUses } from './rules/uses.js';
import type { Box } from './view/raster.js';
import { parseTarget } from './workspace/target-url.js';
import { type Pack, Workspace } from './workspace/workspace.js';

/**
 * The `?sprite` entry: a developer editor of the figures in an unpacked data pack. It reads and
 * writes a folder the person drops on the page; nothing the game serves is read or changed.
 */
export async function renderSpriteEditor(canvas: HTMLCanvasElement, params: URLSearchParams): Promise<void> {
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none';
  const target = parseTarget(params);
  const pack = await askForPack();
  const workspace = new Workspace(canvas, pack);
  window.__spriteEditor = { probe: () => workspace.probe };
  // A pack dropped later replaces this one, which also takes up rule files edited since.
  const refuse = (problem: string): void => workspace.say(problem, true);
  const reopen = async (source: PackSource): Promise<void> => {
    const folder = await PackFolder.open(source);
    if ('problem' in folder) return refuse(folder.problem);
    await rememberFolder(source);
    window.location.reload();
  };
  onFolderDrop(PACK_INI_FILES, reopen, refuse);
  const { uses, figures } = pack;
  // Without a target the first settler with a head opens, the figures edited most.
  const usual = [...uses].find(([, own]) => (own[0]?.heads.length ?? 0) > 0)?.[0];
  const first = target?.figure ?? usual ?? figures[0]?.folder;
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
      'Drag an unpacked data pack from the file manager onto this page: the folder holding "base" and manifest.json. The editor paints the frames of its figures. Saving rewrites the clip files (.bmd) you changed in that folder.',
    ),
    actions,
    status,
  );
  document.body.append(card);

  return new Promise((resolve) => {
    const say = (text: string): void => {
      status.textContent = text;
    };
    const open = async (source: PackSource): Promise<void> => {
      say(`Reading "${source.folder.name}"…`);
      try {
        const pack = await readPack(source);
        if ('problem' in pack) return say(pack.problem);
        // Losing the shortcut to the folder costs a drop next time, no more.
        await rememberFolder(source).catch(() => undefined);
        stopDrops();
        card.remove();
        resolve(pack);
      } catch (err) {
        say(`The folder could not be read: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    /** Ask for the right to write, which the browser may refuse without a click, then open. */
    const askAndOpen = async (source: PackSource): Promise<void> => {
      say(`Allow the browser to change files in "${source.folder.name}".`);
      const granted = await source.folder.requestPermission?.({ mode: 'readwrite' }).catch(() => 'prompt');
      if ((granted ?? 'granted') === 'granted') return open(source);
      offer(source);
      say('The browser needs your permission to read and write the folder.');
    };
    const offer = (source: PackSource): void => {
      const button = el('button', BUTTON_STYLE, `Open "${source.folder.name}"`);
      button.addEventListener('click', () => {
        button.disabled = true;
        void askAndOpen(source).finally(() => {
          button.disabled = false;
        });
      });
      actions.replaceChildren(button);
    };

    if (!takesDroppedFolders()) {
      say(
        window.isSecureContext
          ? 'This browser cannot write into a folder. Open the page in Chrome or Edge.'
          : 'A folder can be opened only on localhost or over https.',
      );
    }
    const stopDrops = onFolderDrop(PACK_INI_FILES, askAndOpen, say);
    void rememberedFolder()
      .catch(() => null)
      .then(async (last) => {
        if (last === null) return;
        const state = (await last.folder.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
        if (state === 'granted') await open(last);
        if (card.isConnected) offer(last);
      });
  });
}

async function readPack(source: PackSource): Promise<Pack | { readonly problem: string }> {
  const folder = await PackFolder.open(source);
  if ('problem' in folder) return folder;
  const [figures, loosePalettes] = await Promise.all([folder.figures(), folder.loosePalettes()]);
  if (figures.length === 0)
    return {
      problem: `"${folder.name}" holds no sprites in "${BASE}/${CLIP_SPRITES_DIR}": it is a pack of an older version.`,
    };
  const rules = await loadPackRules((path) => folder.read(path), figures);
  return { folder, rules, uses: spriteUses(rules), figures, loosePalettes };
}
