import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import OAuthSettingsTab from "./OAuthSettingsTab";

const mockT = (obj: any) => obj.en;

describe("OAuthSettingsTab", () => {
  const defaultProps = {
    t: mockT as any,
    localeTag: "en",
    form: {
      theme: "dark" as const,
      companyName: "Test",
      ceoName: "CEO",
      autoAssign: true,
      autoUpdateEnabled: false,
      defaultProvider: "claude" as const,
      language: "en" as const,
    },
    setForm: vi.fn(),
    persistSettings: vi.fn(),
    oauthLoading: false,
    oauthStatus: {
      storageReady: true,
      providers: {},
    },
    models: {},
    modelsLoading: false,
    refreshing: null as string | null,
    disconnecting: null as string | null,
    savingAccountId: null,
    accountDrafts: {},
    onConnect: vi.fn(),
    onDisconnect: vi.fn(),
    onRefreshToken: vi.fn(),
    onUpdateAccountDraft: vi.fn(),
    onActivateAccount: vi.fn(),
    onSaveAccount: vi.fn(),
    onToggleAccount: vi.fn(),
    onDeleteAccount: vi.fn(),
    onRefresh: vi.fn(),
    deviceCode: null,
    deviceStatus: null,
    deviceError: null,
    onStartDeviceCodeFlow: vi.fn(),
  };

  it("should render all connectable providers", () => {
    render(<OAuthSettingsTab {...defaultProps} />);
    
    expect(screen.getByText("GitHub")).toBeDefined();
    expect(screen.getByText("Antigravity")).toBeDefined();
    expect(screen.getByText("Google")).toBeDefined();
    expect(screen.getByText("X (Twitter)")).toBeDefined();
    expect(screen.getByText("Instagram")).toBeDefined();
    expect(screen.getByText("Reddit")).toBeDefined();
    expect(screen.getByText("Threads")).toBeDefined();
  });

  it("should call onConnect when a social provider's connect button is clicked", () => {
    render(<OAuthSettingsTab {...defaultProps} />);
    
    // Find the "Connect" button for X (Twitter)
    const xSection = screen.getByText("X (Twitter)").closest("div");
    const connectButton = xSection?.querySelector("button");
    
    expect(connectButton).toBeDefined();
    if (connectButton) {
      fireEvent.click(connectButton);
      expect(defaultProps.onConnect).toHaveBeenCalledWith("x");
    }
  });

  it("should call onConnect when the Google (Sheets) provider's connect button is clicked", () => {
    render(<OAuthSettingsTab {...defaultProps} />);
    
    const googleSection = screen.getByText("Google").closest("div");
    const connectButton = googleSection?.querySelector("button");
    
    expect(connectButton).toBeDefined();
    if (connectButton) {
      fireEvent.click(connectButton);
      expect(defaultProps.onConnect).toHaveBeenCalledWith("google");
    }
  });
});
