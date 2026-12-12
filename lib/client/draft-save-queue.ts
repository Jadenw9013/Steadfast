/** Serializes current snapshots; a failed write never discards later edits. */
export function createDraftSaveQueue<T>(options: {
  initial: T;
  revision: string;
  save: (snapshot: T, revision: string) => Promise<string>;
  onState: (state: "dirty" | "saving" | "saved" | "error") => void;
}) {
  let latest = options.initial;
  let version = 0;
  let savedVersion = 0;
  let revision = options.revision;
  let flight: Promise<void> | null = null;
  return {
    get revision() {
      return revision;
    },
    get dirty() {
      return version !== savedVersion;
    },
    update(snapshot: T) {
      latest = snapshot;
      version++;
      options.onState("dirty");
    },
    flush(): Promise<void> {
      if (flight) return flight;
      if (savedVersion === version) return Promise.resolve();
      flight = Promise.resolve().then(async () => {
        try {
          while (savedVersion !== version) {
            const savingVersion = version;
            const snapshot = latest;
            options.onState("saving");
            revision = await options.save(snapshot, revision);
            savedVersion = savingVersion;
          }
          options.onState("saved");
        } catch (error) {
          options.onState("error");
          throw error;
        } finally {
          flight = null;
        }
      });
      return flight;
    },
  };
}
