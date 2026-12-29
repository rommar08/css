"use client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button, Modal } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { useLab } from "@/lib/store/lab";
import { VirtualComputer } from "./VirtualComputer";

export function VirtualComputerPage() {
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  return (
    <div>
      <PageHeader
        eyebrow="Stateful Simulator"
        title="Virtual Computer (SRV-DC01 & PC-CLIENT01)"
        description="Persistent Windows Server 2022 + Windows 11 lab connected to a virtual switch and gateway. Desktop renders movable multi-windows; mobile adapts into a docked full-screen OS."
        actions={
          <Button variant="secondary" size="sm" onClick={() => setConfirm(true)}>
            <RotateCcw size={14} /> Reset Virtual Lab
          </Button>
        }
      />
      <div className="p-3 sm:p-5">
        <VirtualComputer height="calc(100dvh - 11rem)" />
      </div>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Reset entire Virtual Lab?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => { useLab.getState().resetLab(); setConfirm(false); toast({ tone: "info", title: "Virtual Lab reset to factory defaults" }); }}>
              Reset everything
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">This resets SRV-DC01, PC-CLIENT01, Active Directory, DHCP/DNS, router, cabling, and hardware state to initial defaults.</p>
      </Modal>
    </div>
  );
}
