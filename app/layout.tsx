import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Market Sentiment Analyzer",
  description:
    "Sentiment analysis of recent X posts using VADER and an OpenAI judge.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
