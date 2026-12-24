const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rigdeckNative', {
  version: process.versions.electron,
  udpSend: (host, port, data) => ipcRenderer.invoke('udp-send', host, port, Array.from(data)),
  httpGet: (url) => ipcRenderer.invoke('http-get', url),
  httpPost: (url, body, headers) => ipcRenderer.invoke('http-post', url, body, headers),
  httpRequest: (method, url, headers, body) => ipcRenderer.invoke('http-request', method, url, headers, body),
  onSerialPortList: (cb) => ipcRenderer.on('serial-port-list', (_e, list) => cb(list)),
  chooseSerialPort: (portId) => ipcRenderer.send('serial-port-chosen', portId),
  tqslSign: (adif, opts) => ipcRenderer.invoke('tqsl-sign', adif, opts),
  tqslLocations: () => ipcRenderer.invoke('tqsl-locations'),
  clusterTelnet: (host, port, login, lines) => ipcRenderer.invoke('cluster-telnet', host, port, login, lines),
  udpListen: (ports) => ipcRenderer.invoke('udp-listen', ports),
  buildFcc: () => ipcRenderer.invoke('fcc-build'),
  onFccProgress: (cb) => { ipcRenderer.removeAllListeners('fcc-progress'); ipcRenderer.on('fcc-progress', (_e, m) => cb(m)); },
  backupDefaultDir: () => ipcRenderer.invoke('backup-default-dir'),
  backupChooseDir: (current) => ipcRenderer.invoke('backup-choose-dir', current),
  backupWrite: (dir, files, keep) => ipcRenderer.invoke('backup-write', dir, files, keep),
  openFolder: (dir) => ipcRenderer.invoke('open-folder', dir),
  saveTextAs: (name, text) => ipcRenderer.invoke('save-text-as', name, text),
  saveFilesTo: (files) => ipcRenderer.invoke('save-files-to', files),
  onUdpPacket: (cb) => ipcRenderer.on('udp-packet', (_e, port, data, from) => cb(port, new Uint8Array(data), from)),
});
