"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Code2, Copy, Download, ExternalLink, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function ShareEmbedPanel({
  orgName,
  slug,
}: {
  orgName: string;
  slug: string;
}) {
  const [origin, setOrigin] = useState("https://agendamento-saas-eight.vercel.app");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const currentOrigin = window.location.origin;
    const publicUrl = `${currentOrigin}/agendar/${slug}`;
    QRCode.toDataURL(publicUrl, {
      width: 240,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((dataUrl) => {
        setOrigin(currentOrigin);
        setQrDataUrl(dataUrl);
      })
      .catch(() => setQrDataUrl(null));
  }, [slug]);

  const publicUrl = `${origin}/agendar/${slug}`;
  const embedUrl = `${origin}/embed/${slug}`;
  const iframeSnippet = `<iframe src="${embedUrl}" width="100%" height="760" frameborder="0" style="border-radius: 12px; border: 1px solid #e2e8f0;"></iframe>`;

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* QR Code */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-emerald-600" />
            QR Code da Agenda
          </CardTitle>
          <CardDescription>
            Imprima para recepção ou compartilhe no Instagram / WhatsApp.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt={`QR Code de agendamento — ${orgName}`}
                className="h-52 w-52"
              />
            ) : (
              <div className="flex h-52 w-52 items-center justify-center text-xs text-slate-400">
                Gerando QR Code...
              </div>
            )}
          </div>

          <div className="flex w-full gap-2">
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`qrcode-${slug}.png`}
                className="flex-1"
              >
                <Button variant="primary" className="w-full">
                  <Download className="h-4 w-4" />
                  Baixar PNG
                </Button>
              </a>
            )}
            <Button
              variant="outline"
              onClick={() => copyText("public", publicUrl)}
            >
              {copiedKey === "public" ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copiedKey === "public" ? "Copiado" : "Copiar link"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Embed Widget */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Code2 className="h-5 w-5 text-emerald-600" />
            Incorporar no seu site (Widget Embed)
          </CardTitle>
          <CardDescription>
            Cole este código HTML em qualquer site (WordPress, Webflow, landing page)
            para exibir sua agenda sem sair da página.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600">Código &lt;iframe&gt;</p>
            <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs text-emerald-300">
              <code>{iframeSnippet}</code>
            </pre>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              onClick={() => copyText("iframe", iframeSnippet)}
            >
              {copiedKey === "iframe" ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copiedKey === "iframe" ? "Snippet copiado!" : "Copiar código Embed"}
            </Button>

            <a href={embedUrl} target="_blank" rel="noreferrer">
              <Button variant="outline">
                Visualizar modo Embed
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
