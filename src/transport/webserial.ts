// Web Serial transport: Chrome/Edge on macOS, Windows, Linux and Android 17+.
import type { SerialSettings, Transport } from '../radio/types';

export const webSerialSupported = (): boolean =>
  typeof navigator !== 'undefined' && 'serial' in navigator;

export class WebSerialTransport implements Transport {
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  private port: SerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private closing = false;
  label = 'USB serial';

  constructor(private settings: SerialSettings, port?: SerialPort) {
    if (port) this.port = port;
  }

  /** Must be called from a user gesture (button click) the first time. */
  static async pick(settings: SerialSettings): Promise<WebSerialTransport> {
    // No vendor filter: a filtered chooser can't be told apart from "cancelled" when nothing matches,
    // and some users connect through Bluetooth or unusual adapters.
    const port = await navigator.serial.requestPort({});
    return new WebSerialTransport(settings, port);
  }

  /** USB vendor/product of the port (to find it again after it's unplugged and plugged back in). */
  get portInfo(): { usbVendorId?: number; usbProductId?: number } { return this.port?.getInfo() ?? {}; }

  /** Ports the user already granted on an earlier visit (no chooser needed). */
  static async granted(): Promise<SerialPort[]> {
    return webSerialSupported() ? navigator.serial.getPorts() : [];
  }

  async open(): Promise<void> {
    if (!this.port) throw new Error('No serial port selected');
    const info = this.port.getInfo();
    if (info.usbVendorId) {
      this.label = `USB ${info.usbVendorId.toString(16).padStart(4, '0')}:${(info.usbProductId ?? 0)
        .toString(16).padStart(4, '0')}`;
    }
    try {
      await this.port.open({
        baudRate: this.settings.baudRate,
        stopBits: this.settings.stopBits,
        dataBits: 8,
        parity: 'none',
        flowControl: 'none',
        bufferSize: 4096,
      });
    } catch (e) {
      throw new Error(serialOpenHelp((e as Error).message));
    }
    // DTR and RTS are held off (some radios and interfaces key the transmitter with them) unless the radio needs one on
    // ((tr)uSDX: DTR) or Settings → Radio → CAT port DTR/RTS says so.
    try { await this.port.setSignals({ dataTerminalReady: !!this.settings.dtr, requestToSend: !!this.settings.rts }); } catch { /* not supported */ }
    this.closing = false;
    void this.readLoop();
  }

  private async readLoop(): Promise<void> {
    const port = this.port!;
    while (port.readable && !this.closing) {
      this.reader = port.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (value?.length) this.onData?.(value);
        }
      } catch {
        // Device unplugged or framing error; loop exits below if not readable.
      } finally {
        this.reader.releaseLock();
        this.reader = null;
      }
    }
    if (!this.closing) this.onClose?.();
  }

  async write(data: Uint8Array): Promise<void> {
    if (!this.port?.writable) throw new Error('Port not open');
    const w = this.port.writable.getWriter();
    try { await w.write(data); } finally { w.releaseLock(); }
  }

  /** Direct control of DTR/RTS (used for CW/PTT keying on some setups). */
  async setSignals(sig: SerialOutputSignals): Promise<void> {
    await this.port?.setSignals(sig);
  }

  async close(): Promise<void> {
    this.closing = true;
    try { await this.reader?.cancel(); } catch { /* ignore */ }
    try { await this.port?.close(); } catch { /* ignore */ }
  }
}

/** The browser's "Failed to open serial port" says nothing useful: add the likely reasons for this computer. */
export function serialOpenHelp(msg: string, ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''): string {
  if (!/failed to open serial port|access denied|permission|busy|in use/i.test(msg)) return msg;
  const linux = /Linux/.test(ua) && !/Android/.test(ua);
  const why = linux
    ? 'On Linux this is usually permission: run sudo usermod -aG dialout $USER once, then log out and back in (Arch/Manjaro: uucp). ' +
      'Or another program has the port: close WSJT-X, fldigi, flrig or rigctld, and if ModemManager is installed, stop it from probing the radio (sudo systemctl disable --now ModemManager).'
    : /Windows/.test(ua)
      ? 'Another program probably has the port (WSJT-X, fldigi, N1MM, Omni-Rig, the radio maker\'s software): close it and connect again. Check the COM port in Device Manager too.'
      : 'Another program probably has the port (WSJT-X, fldigi, flrig, rigctld): close it and connect again, or unplug and replug the radio.';
  return `Couldn't open the radio's serial port. ${why}`;
}
