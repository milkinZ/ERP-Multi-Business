"use client";

import * as React from "react";

import { Toast, ToastViewport } from "@/components/ui/toast";

type ToastVariant = "info" | "success" | "warning" | "danger";

type ToastMessage = {
  id: number;
  title: string;
  description?: string;
  variant: ToastVariant;
};

type ToastInput = Omit<ToastMessage, "id" | "variant"> & {
  variant?: ToastVariant;
};

type ToastContextValue = {
  toast: (message: ToastInput) => void;
};

const ToastContext = React.createContext<ToastContextValue | null>(null);

function ToastProvider({ children }: { children: React.ReactNode }) {
  const [messages, setMessages] = React.useState<ToastMessage[]>([]);
  const nextId = React.useRef(0);

  const dismiss = React.useCallback((id: number) => {
    setMessages((current) => current.filter((message) => message.id !== id));
  }, []);

  const toast = React.useCallback((message: ToastInput) => {
    const id = ++nextId.current;
    setMessages((current) => [
      ...current.slice(-3),
      { ...message, id, variant: message.variant ?? "info" },
    ]);
  }, []);

  const contextValue = React.useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastViewport>
        {messages.map((message) => (
          <Toast
            key={message.id}
            title={message.title}
            description={message.description}
            variant={message.variant}
            onDismiss={() => dismiss(message.id)}
          />
        ))}
      </ToastViewport>
    </ToastContext.Provider>
  );
}

function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider.");
  }
  return context;
}

export { ToastProvider, useToast };
