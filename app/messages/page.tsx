import type { Metadata } from "next";
import React from "react";
import { MessengerWorkspace } from "@/components/messages/messenger-workspace";

export const metadata: Metadata = {
  title: "Messages",
  description:
    "Real-time direct messages, voice notes with emoji reactions, and live audio & video calls on Socialize.",
};

export default function MessagesPage() {
  return <MessengerWorkspace />;
}
