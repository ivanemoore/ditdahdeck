
declare const __APP_VERSION__: string;
/** The commit and build time ("abc1234567 built 2026-12-30 04:30Z"). */
declare const __APP_BUILD__: string;
declare module '*?worker&inline' {
  const WorkerFactory: new () => Worker;
  export default WorkerFactory;
}
