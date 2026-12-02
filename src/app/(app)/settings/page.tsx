"use client";
import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WhatsAppTab } from "@/components/settings/whatsapp-tab";
import { DeliveryTab } from "@/components/settings/delivery-tab";
import { ProvidersTab } from "@/components/settings/providers-tab";
import { SecurityTab } from "@/components/settings/security-tab";

const TABS = ["whatsapp", "pengiriman", "provider", "keamanan"];

function SettingsInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const q = sp.get("tab") ?? "";
  const tab = TABS.includes(q) ? q : "whatsapp";
  return (
    <div className="mx-auto w-full max-w-3xl p-4 md:p-8">
      <Tabs value={tab} onValueChange={(v) => router.replace(`${pathname}?tab=${v}`)} className="gap-6">
        <TabsList className="!h-9 max-w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <TabsTrigger value="whatsapp" className="px-3">WhatsApp</TabsTrigger>
          <TabsTrigger value="pengiriman" className="px-3">Pengiriman</TabsTrigger>
          <TabsTrigger value="provider" className="px-3">Provider AI</TabsTrigger>
          <TabsTrigger value="keamanan" className="px-3">Keamanan</TabsTrigger>
        </TabsList>
        <TabsContent value="whatsapp"><WhatsAppTab /></TabsContent>
        <TabsContent value="pengiriman"><DeliveryTab /></TabsContent>
        <TabsContent value="provider"><ProvidersTab /></TabsContent>
        <TabsContent value="keamanan"><SecurityTab /></TabsContent>
      </Tabs>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsInner />
    </Suspense>
  );
}
