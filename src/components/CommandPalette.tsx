import * as React from "react";
import { Dialog, DialogContent, DialogTitle } from "@radix-ui/react-dialog";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
} from "./ui/Command";
import {
  LayoutDashboard,
  Briefcase,
  Users,
  CheckSquare,
  Wrench,
  Settings,
  Terminal,
  Link,
  BookOpen,
  PlusCircle,
  HelpCircle,
  ExternalLink,
} from "lucide-react";
import type { View } from "../app/types";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (view: View) => void;
  onCreateTask: () => void;
}

export function CommandPalette({ open, onOpenChange, onNavigate, onCreateTask }: CommandPaletteProps) {
  const runCommand = React.useCallback(
    (command: () => void) => {
      onOpenChange(false);
      command();
    },
    [onOpenChange]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="fixed left-[50%] top-[50%] z-50 w-full max-w-[550px] translate-x-[-50%] translate-y-[-50%] overflow-hidden rounded-xl border border-border bg-card p-0 shadow-2xl outline-none duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <Command>
          <CommandInput placeholder="Type a command or search..." />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            <CommandGroup heading="Navigation">
              <CommandItem onSelect={() => runCommand(() => onNavigate("office"))}>
                <Briefcase className="h-4 w-4" />
                <span>CEO Office</span>
              </CommandItem>
              <CommandItem onSelect={() => runCommand(() => onNavigate("dashboard"))}>
                <LayoutDashboard className="h-4 w-4" />
                <span>Dashboard</span>
              </CommandItem>
              <CommandItem onSelect={() => runCommand(() => onNavigate("tasks"))}>
                <CheckSquare className="h-4 w-4" />
                <span>Tasks</span>
              </CommandItem>
              <CommandItem onSelect={() => runCommand(() => onNavigate("agents"))}>
                <Users className="h-4 w-4" />
                <span>Agents</span>
              </CommandItem>
              <CommandItem onSelect={() => runCommand(() => onNavigate("skills"))}>
                <Wrench className="h-4 w-4" />
                <span>Skills</span>
              </CommandItem>
              <CommandItem onSelect={() => runCommand(() => onNavigate("system-console"))}>
                <Terminal className="h-4 w-4" />
                <span>System Console</span>
              </CommandItem>
              <CommandItem onSelect={() => runCommand(() => onNavigate("connectors"))}>
                <Link className="h-4 w-4" />
                <span>Connectors</span>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Actions">
              <CommandItem onSelect={() => runCommand(() => onCreateTask())}>
                <PlusCircle className="h-4 w-4" />
                <span>Create New Task</span>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Resources">
              <CommandItem onSelect={() => runCommand(() => onNavigate("org-guide"))}>
                <HelpCircle className="h-4 w-4" />
                <span>Organization Guide</span>
              </CommandItem>
              <CommandItem onSelect={() => runCommand(() => onNavigate("docs"))}>
                <BookOpen className="h-4 w-4" />
                <span>Documentation</span>
              </CommandItem>
              <CommandItem onSelect={() => runCommand(() => onNavigate("marketing"))}>
                <ExternalLink className="h-4 w-4" />
                <span>Marketing Site</span>
              </CommandItem>
              <CommandItem onSelect={() => runCommand(() => onNavigate("settings"))}>
                <Settings className="h-4 w-4" />
                <span>Settings</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
