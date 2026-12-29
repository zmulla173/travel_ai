import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

export interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;

export function readFirebaseAppletConfig(): FirebaseAppletConfig | null {
  if (cachedConfig) return cachedConfig;

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(currentDir, '../firebase-applet-config.json'),
    path.resolve(currentDir, '../../firebase-applet-config.json'),
    path.resolve(currentDir, '../../../firebase-applet-config.json'),
  ];

  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const raw = JSON.parse(fs.readFileSync(candidate, 'utf-8')) as Partial<FirebaseAppletConfig>;
      if (raw.projectId && raw.firestoreDatabaseId && raw.apiKey) {
        cachedConfig = {
          projectId: raw.projectId,
          firestoreDatabaseId: raw.firestoreDatabaseId,
          apiKey: raw.apiKey,
        };
        return cachedConfig;
      }
    } catch {
      // Try next candidate path
    }
  }

  return null;
}
