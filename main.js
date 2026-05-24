const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    backgroundColor: '#0d1117',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Inject inspector preload into every webview
  mainWindow.webContents.on('will-attach-webview', (event, webPreferences) => {
    delete webPreferences.preload;
    delete webPreferences.preloadURL;
    webPreferences.preload = path.join(__dirname, 'webview-preload.js');
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = false;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// ── IPC Handlers ────────────────────────────────────────────────────────────

ipcMain.handle('open-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'HTML Files', extensions: ['html', 'htm'] }],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const filePath = result.filePaths[0];
  const content = fs.readFileSync(filePath, 'utf8');
  return { filePath, content };
});

ipcMain.handle('open-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const folderPath = result.filePaths[0];
  const files = collectFiles(folderPath);
  return { folderPath, files };
});

ipcMain.handle('read-file', async (_event, filePath) => {
  try {
    return { success: true, content: fs.readFileSync(filePath, 'utf8') };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('write-file', async (_event, filePath, content) => {
  try {
    fs.writeFileSync(filePath, content, 'utf8');
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('save-dialog', async (_event, defaultPath) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath,
    filters: [{ name: 'CSS Files', extensions: ['css'] }],
  });
  return result.canceled ? null : result.filePath;
});

ipcMain.handle('get-webview-preload-path', () => {
  return path.join(__dirname, 'webview-preload.js');
});

ipcMain.handle('resolve-stylesheets', async (_event, htmlPath, hrefs) => {
  // Resolve each href relative to the HTML file & filter to local files that exist
  const baseDir = path.dirname(htmlPath);
  const resolved = [];
  for (const href of hrefs) {
    if (/^(https?:)?\/\//i.test(href)) continue;          // skip remote
    if (href.startsWith('data:')) continue;
    const abs = path.isAbsolute(href) ? href : path.resolve(baseDir, href);
    try {
      if (fs.statSync(abs).isFile()) resolved.push(abs);
    } catch { /* missing */ }
  }
  return resolved;
});

ipcMain.handle('apply-css-changes', async (_event, cssFiles, changes) => {
  // changes = { selector: { prop: value } }  (kebab-case props)
  // Strategy: try each css file in order, modify the first one that already contains the selector;
  // if no file has it, append to the last file.
  const result = { updated: [], created: [] };

  for (const [selector, props] of Object.entries(changes)) {
    if (!Object.keys(props).length) continue;

    let placed = false;
    for (const file of cssFiles) {
      const css = fs.readFileSync(file, 'utf8');
      if (containsSelector(css, selector)) {
        const next = upsertDeclarations(css, selector, props);
        fs.writeFileSync(file, next, 'utf8');
        if (!result.updated.includes(file)) result.updated.push(file);
        placed = true;
        break;
      }
    }

    if (!placed && cssFiles.length) {
      // Append at the bottom of the last stylesheet
      const target = cssFiles[cssFiles.length - 1];
      const css = fs.readFileSync(target, 'utf8');
      const next = appendRule(css, selector, props);
      fs.writeFileSync(target, next, 'utf8');
      if (!result.updated.includes(target)) result.updated.push(target);
    }
  }

  return result;
});

// ── CSS rewriter (intentionally simple — handles flat rules, no @media nesting) ──
function escRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function containsSelector(css, selector) {
  const re = new RegExp(`(?:^|\\})\\s*(?:[^{}]*,\\s*)?${escRegex(selector)}\\s*(?:,[^{}]*)?\\{`, 'm');
  return re.test(css);
}

function upsertDeclarations(css, selector, props) {
  // Replace declarations inside the first matching rule (exact selector or part of comma list)
  const re = new RegExp(`((?:^|\\})\\s*(?:[^{}]*,\\s*)?${escRegex(selector)}\\s*(?:,[^{}]*)?\\{)([^}]*)(\\})`, 'm');
  return css.replace(re, (_m, head, body, tail) => {
    let next = body;
    for (const [prop, val] of Object.entries(props)) {
      const pre = new RegExp(`(^|;|\\n)\\s*${escRegex(prop)}\\s*:[^;]*;?`, 'g');
      if (pre.test(next)) {
        next = next.replace(pre, (_mm, sep) => `${sep}\n  ${prop}: ${val};`);
      } else {
        next = next.replace(/\s*$/, `\n  ${prop}: ${val};\n`);
      }
    }
    return `${head}${next}${tail}`;
  });
}

function appendRule(css, selector, props) {
  const decls = Object.entries(props).map(([k, v]) => `  ${k}: ${v};`).join('\n');
  const sep = css.endsWith('\n') ? '' : '\n';
  return `${css}${sep}\n/* added by Publishing Tool */\n${selector} {\n${decls}\n}\n`;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function collectFiles(dir, list = []) {
  let entries;
  try { entries = fs.readdirSync(dir); } catch { return list; }

  for (const entry of entries) {
    if (entry.startsWith('.') || entry === 'node_modules') continue;
    const full = path.join(dir, entry);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      collectFiles(full, list);
    } else if (/\.(html?|css|js)$/i.test(entry)) {
      list.push(full);
    }
  }
  return list;
}
