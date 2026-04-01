type Handler = (data: any) => void | Promise<void>;

export class MockRedisService {
  private readonly storage = new Map<string, string>();
  private readonly handlers = new Map<string, Handler[]>();

  async onModuleInit(): Promise<void> {
    return;
  }

  async onModuleDestroy(): Promise<void> {
    this.handlers.clear();
  }

  async get(key: string): Promise<string | null> {
    return this.storage.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.storage.set(key, value);
  }

  async del(key: string): Promise<void> {
    this.storage.delete(key);
  }

  async getParsedJson<T>(key: string): Promise<T | null> {
    const value = await this.get(key);
    return value ? JSON.parse(value) : null;
  }

  async publish(channel: string, payload: any): Promise<number> {
    const message =
      typeof payload === 'string' ? payload : JSON.stringify(payload);
    const listeners = this.handlers.get(channel);
    if (!listeners || listeners.length === 0) {
      return 0;
    }

    for (const listener of listeners) {
      const parsed = this.safeParse(message);
      await Promise.resolve(listener(parsed));
    }

    return listeners.length;
  }

  async subscribe(
    channel: string,
    listener: Handler,
  ): Promise<() => Promise<void>> {
    const listeners = this.handlers.get(channel);
    if (listeners) {
      listeners.push(listener);
    } else {
      this.handlers.set(channel, [listener]);
    }

    return async () => {
      const currentListeners = this.handlers.get(channel);
      if (!currentListeners) {
        return;
      }

      const handlerIndex = currentListeners.indexOf(listener);
      if (handlerIndex >= 0) {
        currentListeners.splice(handlerIndex, 1);
      }

      if (!currentListeners.length) {
        this.handlers.delete(channel);
      }
    };
  }

  private safeParse(message: string): unknown {
    try {
      return JSON.parse(message);
    } catch {
      return message;
    }
  }
}
