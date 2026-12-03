import type { ReactNode } from "react";

export default function RootTemplate({ children }: { children: ReactNode }) {
  return (
    <div className="page-enter min-h-full flex-1 flex flex-col">
      {children}
    </div>
  );
}
