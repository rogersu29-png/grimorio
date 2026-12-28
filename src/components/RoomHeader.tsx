import { ROOMS, type NavRoute } from "../lib/rooms";

export function RoomHeader({ room, detail, children }: { room: NavRoute; detail?: React.ReactNode; children?: React.ReactNode }) {
  const r = ROOMS[room];
  return (
    <header className="page-header">
      <div><h1>{r.name}</h1><p className="quiet">{r.intro}{detail && <> {detail}</>}</p></div>
      {children}
    </header>
  );
}
