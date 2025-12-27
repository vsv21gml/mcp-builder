import { Sidebar } from "../components/Sidebar";

export default function DeploymentsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-area card-glow" style={{ margin: 16 }}>
        {children}
      </div>
    </div>
  );
}
