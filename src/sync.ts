import * as fs from "fs";
import * as path from "path";
import { google } from "googleapis";
import { loadConfig } from "./config";

const SCOPES = ["https://www.googleapis.com/auth/drive.readonly"];

async function authorize(credentialsPath: string) {
  const content = fs.readFileSync(credentialsPath, "utf-8");
  const credentials = JSON.parse(content);

  // Support service account credentials
  if (credentials.type === "service_account") {
    const auth = new google.auth.GoogleAuth({
      keyFile: credentialsPath,
      scopes: SCOPES,
    });
    return auth;
  }

  // Support OAuth2 credentials (installed app)
  const { client_id, client_secret } = credentials.installed || credentials.web;
  const oauth2 = new google.auth.OAuth2(client_id, client_secret, "urn:ietf:wg:oauth:2.0:oob");

  const tokenPath = credentialsPath.replace(/\.json$/, ".token.json");
  if (fs.existsSync(tokenPath)) {
    const token = JSON.parse(fs.readFileSync(tokenPath, "utf-8"));
    oauth2.setCredentials(token);
    return oauth2;
  }

  console.error(
    "No token found. Run with --auth flag first to generate a token,",
    "or use a service account credentials file."
  );
  process.exit(1);
}

async function listFolders(drive: ReturnType<typeof google.drive>, parentId: string) {
  const res = await drive.files.list({
    q: `'${parentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: "files(id, name)",
    pageSize: 100,
  });
  return res.data.files || [];
}

async function listImages(drive: ReturnType<typeof google.drive>, folderId: string) {
  const res = await drive.files.list({
    q: `'${folderId}' in parents and mimeType contains 'image/' and trashed = false`,
    fields: "files(id, name, modifiedTime, size)",
    pageSize: 1000,
  });
  return res.data.files || [];
}

async function downloadFile(
  drive: ReturnType<typeof google.drive>,
  fileId: string,
  destPath: string
) {
  const dest = fs.createWriteStream(destPath);
  const res = await drive.files.get({ fileId, alt: "media" }, { responseType: "stream" });
  return new Promise<void>((resolve, reject) => {
    (res.data as NodeJS.ReadableStream).pipe(dest);
    dest.on("finish", resolve);
    dest.on("error", reject);
  });
}

async function syncFolder(
  drive: ReturnType<typeof google.drive>,
  folderId: string,
  localDir: string,
  folderName: string
) {
  const categoryDir = path.join(localDir, folderName);
  fs.mkdirSync(categoryDir, { recursive: true });

  const remoteFiles = await listImages(drive, folderId);
  const localFiles = new Set(fs.readdirSync(categoryDir));
  const remoteNames = new Set(remoteFiles.map((f) => f.name!));

  // Download new/updated files
  for (const file of remoteFiles) {
    const localPath = path.join(categoryDir, file.name!);
    if (localFiles.has(file.name!)) {
      const stat = fs.statSync(localPath);
      const remoteModified = new Date(file.modifiedTime!);
      if (stat.mtime >= remoteModified) continue;
    }
    console.log(`  Downloading: ${file.name}`);
    await downloadFile(drive, file.id!, localPath);
  }

  // Remove files no longer on Drive
  for (const localFile of localFiles) {
    if (!remoteNames.has(localFile)) {
      console.log(`  Removing: ${localFile}`);
      fs.unlinkSync(path.join(categoryDir, localFile));
    }
  }
}

async function main() {
  const config = loadConfig();
  if (!config.driveSync.enabled) {
    console.log("Drive sync is disabled in config.json. Set driveSync.enabled = true to use.");
    return;
  }
  if (!config.driveSync.folderId) {
    console.error("No driveSync.folderId set in config.json.");
    process.exit(1);
  }

  console.log("Authorizing with Google Drive...");
  const auth = await authorize(config.driveSync.credentialsPath);
  const drive = google.drive({ version: "v3", auth });

  console.log(`Syncing from Drive folder: ${config.driveSync.folderId}`);
  console.log(`Local posters directory: ${config.postersDir}`);
  fs.mkdirSync(config.postersDir, { recursive: true });

  // Each subfolder in the Drive folder becomes a category
  const folders = await listFolders(drive, config.driveSync.folderId);

  if (folders.length === 0) {
    console.log("No subfolders found. Syncing root folder as 'default' category...");
    await syncFolder(drive, config.driveSync.folderId, config.postersDir, "default");
  } else {
    for (const folder of folders) {
      console.log(`Syncing category: ${folder.name}`);
      await syncFolder(drive, folder.id!, config.postersDir, folder.name!);
    }
  }

  console.log("Sync complete.");
}

main().catch((err) => {
  console.error("Sync failed:", err);
  process.exit(1);
});
