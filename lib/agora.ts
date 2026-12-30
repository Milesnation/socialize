import "server-only";
import { RtcRole, RtcTokenBuilder } from "agora-token";

export interface AgoraRtcCredentials {
  appId: string;
  channelName: string;
  token: string;
  uid: string;
  expiresIn: number;
}

export function mintAgoraRtcToken(
  channelName: string,
  userAccount: string,
  expireSeconds = 3600
): AgoraRtcCredentials {
  const appId = process.env.NEXT_PUBLIC_AGORA_APP_ID;
  const appCertificate = process.env.AGORA_APP_CERTIFICATE;

  if (!appId || !appCertificate) {
    throw new Error(
      "Agora credentials (NEXT_PUBLIC_AGORA_APP_ID and AGORA_APP_CERTIFICATE) are not configured."
    );
  }

  // agora-token v2 expects relative expiration durations in seconds
  const token = RtcTokenBuilder.buildTokenWithUserAccount(
    appId,
    appCertificate,
    channelName,
    userAccount,
    RtcRole.PUBLISHER,
    expireSeconds,
    expireSeconds
  );

  return {
    appId,
    channelName,
    token,
    uid: userAccount,
    expiresIn: expireSeconds,
  };
}
