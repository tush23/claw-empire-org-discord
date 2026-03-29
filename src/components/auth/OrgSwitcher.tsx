import { useState, useRef, useEffect } from "react";
import * as api from "../../api/auth";
import { useI18n } from "../../i18n";
import type { Org, User } from "../../types";

interface OrgSwitcherProps {
  user: User;
  orgs: Org[];
  activeOrg: Org;
  onSwitchOrg: (orgId: string) => void;
  onCreateNew: () => void;
  onLogout: () => void;
}

export default function OrgSwitcher({ user, orgs, activeOrg, onSwitchOrg, onCreateNew, onLogout }: OrgSwitcherProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative mt-auto pt-4 border-t border-border/50" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center w-full p-2 rounded-lg hover:bg-accent transition-colors group"
      >
        <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center text-primary font-bold mr-3">
          {activeOrg.name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 text-left overflow-hidden">
          <p className="text-sm font-semibold text-foreground truncate">{activeOrg.name}</p>
          <p className="text-xs text-muted-foreground truncate">{user.email}</p>
        </div>
        <svg 
          className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`} 
          fill="none" viewBox="0 0 24 24" stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute bottom-full left-0 w-full mb-2 bg-card border border-border rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className="p-2 border-b border-border/50">
            <p className="px-3 py-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
              {t({ en: "Workspaces", ko: "워크스페이스" })}
            </p>
            <div className="max-h-48 overflow-y-auto">
              {orgs.map((org) => (
                <button
                  key={org.id}
                  onClick={() => {
                    onSwitchOrg(org.id);
                    setIsOpen(false);
                  }}
                  className={`flex items-center w-full px-3 py-2 text-sm rounded-md transition-colors ${
                    org.id === activeOrg.id ? 'bg-primary/10 text-primary font-medium' : 'text-foreground hover:bg-accent'
                  }`}
                >
                  <span className="truncate">{org.name}</span>
                  {org.id === activeOrg.id && (
                    <svg className="ml-auto h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="p-1">
            <button
              onClick={() => {
                onCreateNew();
                setIsOpen(false);
              }}
              className="flex items-center w-full px-3 py-2 text-sm text-foreground hover:bg-accent rounded-md transition-colors"
            >
              <span className="mr-2 text-lg">+</span>
              {t({ en: "New Workspace", ko: "새 워크스페이스" })}
            </button>
            <button
              onClick={onLogout}
              className="flex items-center w-full px-3 py-2 text-sm text-destructive hover:bg-destructive/10 rounded-md transition-colors"
            >
              <svg className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              {t({ en: "Sign Out", ko: "로그아웃" })}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
