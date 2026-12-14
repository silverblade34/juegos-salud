import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./AppShell";
import { DailyBonus } from "@/features/wallet/DailyBonus";

const Home = lazy(() => import("@/features/catalog/HomePage"));
const GameDetail = lazy(() => import("@/features/catalog/GameDetailPage"));
const PlayLocal = lazy(() => import("@/features/catalog/PlayPage"));
const RoomPage = lazy(() => import("@/features/rooms/RoomPage"));
const JoinPage = lazy(() => import("@/features/rooms/JoinPage"));
const WalletPage = lazy(() => import("@/features/wallet/WalletPage"));
const CoverStudio = import.meta.env.DEV ? lazy(() => import("@/features/catalog/dev/CoverStudio")) : null;
const LandmarkPicker = import.meta.env.DEV ? lazy(() => import("@/games/osteo/dev/LandmarkPicker")) : null;
const PatientLab = import.meta.env.DEV ? lazy(() => import("@/games/guardia/dev/PatientLab")) : null;
const SpecimenGallery = import.meta.env.DEV ? lazy(() => import("@/features/histology/dev/SpecimenGallery")) : null;

export function App() {
  return (
    <BrowserRouter>
      <DailyBonus />
      <Suspense fallback={<div className="page-loading" />}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Home />} />
            <Route path="juego/:gameId" element={<GameDetail />} />
            <Route path="unirse" element={<JoinPage />} />
            <Route path="creditos" element={<WalletPage />} />
          </Route>
          {/* pantallas de juego a pantalla completa */}
          <Route path="jugar/:gameId" element={<PlayLocal />} />
          <Route path="sala/:code" element={<RoomPage />} />
          {CoverStudio && <Route path="dev/portadas" element={<CoverStudio />} />}
          {SpecimenGallery && <Route path="dev/muestras" element={<SpecimenGallery />} />}
          {LandmarkPicker && <Route path="dev/huesos" element={<LandmarkPicker />} />}
          {PatientLab && <Route path="dev/paciente" element={<PatientLab />} />}
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
