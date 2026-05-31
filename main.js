const { app, BrowserWindow } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow;
let javaProcess;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  // Load the frontend HTML file
  mainWindow.loadFile(path.join(__dirname, 'frontend', 'index.html'));
  
  // Optional: Open DevTools for debugging
  // mainWindow.webContents.openDevTools();
}

function startJavaBackend() {
  const isPackaged = app.isPackaged;
  let jarPath;

  // Dynamically determine the path to the JAR file
  if (isPackaged) {
    // Path when running as a compiled .exe
    jarPath = path.join(process.resourcesPath, 'backend', 'app.jar');
  } else {
    // Path when running via 'npm start' during development
    jarPath = path.join(__dirname, 'backend', 'app.jar');
  }

  // Spawn the Java process
  // Note: If you bundle a JRE, replace 'java' with the path to your bundled java.exe
  javaProcess = spawn('java', ['-jar', jarPath]);

  // Log Java output to the Electron console
  javaProcess.stdout.on('data', (data) => {
    console.log(`Backend: ${data}`);
  });

  // Log Java errors to the Electron console
  javaProcess.stderr.on('data', (data) => {
    console.error(`Backend Error: ${data}`);
  });
}

app.whenReady().then(() => {
  // 1. Start the Java backend
  startJavaBackend();
  
  // 2. Give the JAR a brief moment to boot up before showing the UI
  setTimeout(createWindow, 2000); 

  app.on('activate', () => {
    // On macOS it's common to re-create a window when the dock icon is clicked
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Cleanly kill the Java process when the user closes the app
app.on('will-quit', () => {
  if (javaProcess) {
    console.log('Shutting down Java backend...');
    javaProcess.kill('SIGINT');
  }
});

// Quit when all windows are closed, except on macOS
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});