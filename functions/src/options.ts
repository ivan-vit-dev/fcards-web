// Global options for every function. Each module that defines functions imports this file
// FIRST: imports run before the importing file's own code, so a setGlobalOptions() call in
// index.ts came too late for functions defined in billing.ts / roles.ts / notify.ts — they
// silently landed in the default region (us-central1) while the client calls europe-west1.
import { setGlobalOptions } from "firebase-functions/v2";

setGlobalOptions({ region: "europe-west1", timeoutSeconds: 300 });
