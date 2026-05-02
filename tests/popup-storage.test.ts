import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type StorageRecord = Record<string, unknown>;

interface StorageAreaLike {
  get(
    keys?: string | string[] | StorageRecord | null,
    callback?: (items: StorageRecord) => void
  ): Promise<StorageRecord> | void;
  set(items: StorageRecord, callback?: () => void): Promise<void> | void;
}

interface ExtensionApi {
  runtime?: {
    lastError?: {
      message?: string;
    };
  };
  storage?: {
    sync?: StorageAreaLike;
    local?: StorageAreaLike;
  };
}

interface SharedStorageAdapter {
  area: "sync" | "local";
  get(keys?: string | string[] | null): Promise<StorageRecord>;
  set(items: StorageRecord): Promise<void>;
}

function clearStorageGlobals(): void {
  const runtime = globalThis as typeof globalThis & {
    browser?: ExtensionApi;
    chrome?: ExtensionApi;
    __consoleSilencerStorage?: SharedStorageAdapter;
  };

  delete runtime.browser;
  delete runtime.chrome;
  delete runtime.__consoleSilencerStorage;
}

function buildResult(data: StorageRecord, keys?: string | string[] | StorageRecord | null): StorageRecord {
  if (keys === null || typeof keys === "undefined") {
    return { ...data };
  }

  if (typeof keys === "string") {
    return { [keys]: data[keys] };
  }

  if (Array.isArray(keys)) {
    return Object.fromEntries(keys.map((key) => [key, data[key]]));
  }

  return {
    ...keys,
    ...Object.fromEntries(Object.keys(keys).filter((key) => key in data).map((key) => [key, data[key]]))
  };
}

function createStorageArea(
  runtime: NonNullable<ExtensionApi["runtime"]>,
  options: {
    data?: StorageRecord;
    getError?: string;
    setError?: string;
  } = {}
): { storage: StorageAreaLike; state: StorageRecord } {
  const state = { ...(options.data ?? {}) };

  const storage: StorageAreaLike = {
    get: vi.fn((keys = null, callback) => {
      runtime.lastError = options.getError ? { message: options.getError } : undefined;
      callback?.(buildResult(state, keys));
    }),
    set: vi.fn((items, callback) => {
      runtime.lastError = options.setError ? { message: options.setError } : undefined;
      if (!options.setError) {
        Object.assign(state, items);
      }
      callback?.();
    })
  };

  return { storage, state };
}

async function loadStorageAdapter(api: ExtensionApi): Promise<SharedStorageAdapter> {
  vi.resetModules();
  clearStorageGlobals();

  (globalThis as typeof globalThis & { browser?: ExtensionApi }).browser = api;

  await import("../extension/src/sync/storage.ts");

  const adapter = (globalThis as typeof globalThis & {
    __consoleSilencerStorage?: SharedStorageAdapter;
  }).__consoleSilencerStorage;

  if (!adapter) {
    throw new Error("Expected the storage side-effect module to register an adapter.");
  }

  return adapter;
}

describe("extension storage adapter", () => {
  beforeEach(() => {
    clearStorageGlobals();
  });

  afterEach(() => {
    clearStorageGlobals();
  });

  it("uses sync storage when it is available", async () => {
    const runtime: NonNullable<ExtensionApi["runtime"]> = {};
    const syncArea = createStorageArea(runtime, {
      data: { theme: "dark" }
    });
    const localArea = createStorageArea(runtime, {
      data: { theme: "light" }
    });
    const adapter = await loadStorageAdapter({
      runtime,
      storage: {
        sync: syncArea.storage,
        local: localArea.storage
      }
    });

    expect(adapter.area).toBe("sync");
    await expect(adapter.get("theme")).resolves.toEqual({ theme: "dark" });

    await adapter.set({ enabled: true });

    expect(syncArea.storage.get).toHaveBeenCalledTimes(1);
    expect(localArea.storage.get).not.toHaveBeenCalled();
    expect(syncArea.state).toMatchObject({ theme: "dark", enabled: true });
  });

  it("falls back to local storage when sync is unavailable", async () => {
    const runtime: NonNullable<ExtensionApi["runtime"]> = {};
    const localArea = createStorageArea(runtime, {
      data: { theme: "light" }
    });
    const adapter = await loadStorageAdapter({
      runtime,
      storage: {
        local: localArea.storage
      }
    });

    expect(adapter.area).toBe("local");
    await expect(adapter.get("theme")).resolves.toEqual({ theme: "light" });
    expect(localArea.storage.get).toHaveBeenCalledTimes(1);
  });

  it("rejects get and set when runtime.lastError is reported", async () => {
    const runtime: NonNullable<ExtensionApi["runtime"]> = {};
    const syncArea = createStorageArea(runtime, {
      getError: "sync get failed",
      setError: "sync set failed"
    });
    const localArea = createStorageArea(runtime);
    const adapter = await loadStorageAdapter({
      runtime,
      storage: {
        sync: syncArea.storage,
        local: localArea.storage
      }
    });

    await expect(adapter.get("theme")).rejects.toThrow("sync get failed");
    await expect(adapter.set({ theme: "dark" })).rejects.toThrow("sync set failed");
  });
});
