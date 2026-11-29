/**
 * What an error report may contain (REBUILD_PLAN W7): the error's type and where
 * in our code it happened. Messages, page addresses, requests, breadcrumbs and
 * anything about the user are left out, because they can hold page text,
 * questions, links or emails. Reports are rebuilt from this list, not filtered,
 * so a new SDK field can't slip through.
 */
interface Frame {
  filename?: string;
  function?: string;
  lineno?: number;
  colno?: number;
  in_app?: boolean;
}

interface ReportLike {
  event_id?: string;
  timestamp?: number;
  platform?: string;
  release?: string;
  environment?: string;
  exception?: {
    values?: Array<{ type?: string; stacktrace?: { frames?: Frame[] } }>;
  };
}

const OUR_FILE = /\/(?:assets\/[\w.-]+|background|content|src\/[\w./-]+)(?:\.[cm]?[jt]sx?)?$/;

/** Our own script's path without host or query; any other address is hidden. */
export function safeFilename(filename: string | undefined): string {
  const path = (filename ?? "").replace(/[?#].*$/, "").replace(/^[a-z-]+:\/\/[^/]*/i, "");
  return OUR_FILE.test(path) ? path : "[hidden]";
}

export function safeReport(event: ReportLike, component: string) {
  return {
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    release: event.release,
    environment: event.environment,
    level: "error" as const,
    tags: { component },
    exception: {
      values: (event.exception?.values ?? []).map((value) => ({
        // A type is a class name; anything else could be a message.
        type: /^[A-Za-z_$][\w$]{0,60}$/.test(value.type ?? "") ? value.type : "Error",
        value: "[removed]",
        stacktrace: {
          frames: (value.stacktrace?.frames ?? []).map((frame) => ({
            filename: safeFilename(frame.filename),
            function: /^[\w$.<> ]{1,80}$/.test(frame.function ?? "") ? frame.function : "?",
            lineno: frame.lineno,
            colno: frame.colno,
            in_app: frame.in_app,
          })),
        },
      })),
    },
  };
}
