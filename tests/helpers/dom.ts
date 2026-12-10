/**
 * A browser-like DOM for interaction tests (happy-dom). Node's own fetch, Request, Response and Headers
 * are kept, so the real API route handlers can serve the components' requests in-process.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator";

const { fetch, Request, Response, Headers } = globalThis;
GlobalRegistrator.register({ url: "http://localhost/", width: 1280, height: 900 });
Object.assign(globalThis, { fetch, Request, Response, Headers, IS_REACT_ACT_ENVIRONMENT: true });
