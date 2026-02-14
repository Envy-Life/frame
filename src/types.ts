export interface DriveSyncConfig {
  enabled: boolean;
  credentialsPath: string;
  folderId: string;
  intervalMinutes: number;
}

export interface Config {
  category: string;
  secondsPerImage: number;
  fadeMs: number;
  shuffle: boolean;
  postersDir: string;
  driveSync: DriveSyncConfig;
  port: number;
}

export interface PlaylistResponse {
  category: string;
  images: string[];
  secondsPerImage: number;
  fadeMs: number;
  shuffle: boolean;
}
