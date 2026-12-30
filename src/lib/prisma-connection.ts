import { AsyncLocalStorage } from "node:async_hooks";
import { PrismaNeon } from "@prisma/adapter-neon";

const connectionTimeoutMs = 4_000;
const retryDelayMs = 200;
const readConnection = new AsyncLocalStorage<boolean>();
const modelReads = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

const connectionMessages = {
  websocket_open: "Could not open a database WebSocket connection.",
  connection_closed: "The database connection closed before it was ready.",
  websocket_setup: "Could not set up the database WebSocket connection.",
  connection_timeout: "Timed out opening a database connection.",
  pool_wait_timeout: "Timed out waiting for a database connection.",
  websocket_after_checkout: "The database WebSocket connection failed during a query.",
};

type FailureKind = keyof typeof connectionMessages;
type Adapter = Awaited<ReturnType<PrismaNeon["connect"]>>;
type PoolConnectCallback = Parameters<
  ReturnType<Adapter["underlyingDriver"]>["connect"]
>[0];
type PoolClient = NonNullable<Parameters<PoolConnectCallback>[1]>;

function isSocketError(error: unknown) {
  return error instanceof Event && error.type === "error";
}

function acquisitionFailure(error: unknown): FailureKind | undefined {
  if (isSocketError(error)) return "websocket_open";
  if (!(error instanceof Error)) return;
  if (error.message === "Connection terminated due to connection timeout") {
    return "connection_timeout";
  }
  if (error.message === "Connection terminated unexpectedly") {
    return "connection_closed";
  }
  if (error.message === "timeout exceeded when trying to connect") {
    return "pool_wait_timeout";
  }
  if (
    error.message.startsWith(
      "All attempts to open a WebSocket to connect to the database failed.",
    )
  ) {
    return "websocket_setup";
  }
}

function reportFailure(kind: FailureKind, attempt: number, retrying = false) {
  console.warn(
    JSON.stringify({
      level: "warn",
      source: "prisma.connection",
      kind,
      attempt,
      retrying,
    }),
  );
  return new Error(connectionMessages[kind]);
}

export function runPrismaOperation<T>(
  context: { operation: string; model?: string },
  query: () => PromiseLike<T>,
) {
  // Prisma exposes transaction metadata here at runtime, including for compacted batches.
  // Require the metadata to be present before allowing a retry.
  const params = "__internalParams" in context ? context.__internalParams : null;
  const mayRetry =
    context.model !== undefined &&
    modelReads.has(context.operation) &&
    params !== null &&
    typeof params === "object" &&
    "transaction" in params &&
    params.transaction === undefined;

  return readConnection.run(mayRetry, async () => {
    try {
      return await query();
    } catch (error) {
      if (isSocketError(error)) throw reportFailure("websocket_after_checkout", 1);
      throw error;
    }
  });
}

export class ResilientPrismaNeon extends PrismaNeon {
  constructor(connectionString: string) {
    super({ connectionString, connectionTimeoutMillis: connectionTimeoutMs });
  }

  override async connect() {
    const adapter = await super.connect();
    const pool = adapter.underlyingDriver();
    const connect = pool.connect.bind(pool);
    const NeonClient = pool.Client;

    // The pool removes a failed new client from its list without closing its socket.
    pool.Client = class extends NeonClient {
      override connect(): Promise<void>;
      override connect(callback: (error?: Error) => void): void;
      override connect(callback?: (error?: Error) => void) {
        if (!callback) return super.connect();
        let completed = false;
        super.connect((error) => {
          // A WebSocket can report another error after it has closed.
          if (completed) return;
          completed = true;
          if (error && !this.neonConfig.destroyed) this.neonConfig.destroy();
          callback(error);
        });
      }
    };

    function acquire(): Promise<PoolClient>;
    function acquire(callback: PoolConnectCallback): void;
    function acquire(callback?: PoolConnectCallback) {
      // The adapter starts transactions through the Promise overload.
      if (!callback) {
        return connect().catch((error: unknown) => {
          const kind = acquisitionFailure(error);
          throw kind ? reportFailure(kind, 1) : error;
        });
      }

      // Pool.query uses the callback overload and sends SQL only after it succeeds.
      // Capture the scope before entering the shared pool queue.
      const mayRetry = readConnection.getStore() === true;
      const attempt = (attemptNumber: number) => {
        connect((error, client, release) => {
          const kind = acquisitionFailure(error);
          if (!kind) {
            callback(error, client, release);
            return;
          }
          const retrying =
            mayRetry &&
            attemptNumber === 1 &&
            (kind === "websocket_open" ||
              kind === "connection_closed" ||
              kind === "connection_timeout");
          const failure = reportFailure(kind, attemptNumber, retrying);
          if (retrying) {
            setTimeout(() => attempt(2), retryDelayMs);
          } else {
            callback(failure, client, release);
          }
        });
      };
      attempt(1);
    }

    pool.connect = acquire;
    const startTransaction = adapter.startTransaction.bind(adapter);
    adapter.startTransaction = async (isolationLevel) => {
      try {
        return await startTransaction(isolationLevel);
      } catch (error) {
        if (isSocketError(error)) throw reportFailure("websocket_after_checkout", 1);
        throw error;
      }
    };
    return adapter;
  }
}
