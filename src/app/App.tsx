import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./AppShell";
import { DailyBonus } from "@/features/wallet/DailyBonus";
import { RequireAuth } from "@/features/account/Login";
import { FunLoader } from "@/ui/mascot/FunLoader";
import { NotFound } from "@/ui/mascot/NotFound";

const Home = lazy(() => import("@/features/catalog/HomePage"));
const GameDetail = lazy(() => import("@/features/catalog/GameDetailPage"));
const PlayLocal = lazy(() => import("@/features/catalog/PlayPage"));
const RoomPage = lazy(() => import("@/features/rooms/RoomPage"));
const JoinPage = lazy(() => import("@/features/rooms/JoinPage"));
const WalletPage = lazy(() => import("@/features/wallet/WalletPage"));
const AccountPage = lazy(() => import("@/features/account/AccountPage"));
const CoverStudio = import.meta.env.DEV ? lazy(() => import("@/features/catalog/dev/CoverStudio")) : null;
const LandmarkPicker = import.meta.env.DEV ? lazy(() => import("@/games/osteo/dev/LandmarkPicker")) : null;
const MascotGallery = import.meta.env.DEV ? lazy(() => import("@/ui/mascot/dev/MascotGallery")) : null;
const PatientLab = import.meta.env.DEV ? lazy(() => import("@/games/guardia/dev/PatientLab")) : null;
const MediPolisLab = import.meta.env.DEV ? lazy(() => import("@/games/medipolis/dev/MediPolisLab")) : null;
const SpecimenGallery = import.meta.env.DEV ? lazy(() => import("@/features/histology/dev/SpecimenGallery")) : null;

export function App() {
  return (
    <BrowserRouter>
      <DailyBonus />
      <Suspense fallback={<FunLoader full />}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Home />} />
            <Route path="juego/:gameId" element={<GameDetail />} />
            <Route path="unirse" element={<JoinPage />} />
            <Route path="creditos" element={<RequireAuth reason="Entra con tu cuenta para ver y recargar tus créditos."><WalletPage /></RequireAuth>} />
            <Route path="cuenta" element={<AccountPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          {/* pantallas de juego a pantalla completa */}
          {/* jugar requiere cuenta: sin sesión se muestra el acceso con Google */}
          <Route path="jugar/:gameId" element={<RequireAuth><PlayLocal /></RequireAuth>} />
          <Route path="sala/:code" element={<RequireAuth reason="Entra con tu cuenta para unirte a la sala de tu grupo."><RoomPage /></RequireAuth>} />
          {CoverStudio && <Route path="dev/portadas" element={<CoverStudio />} />}
          {SpecimenGallery && <Route path="dev/muestras" element={<SpecimenGallery />} />}
          {LandmarkPicker && <Route path="dev/huesos" element={<LandmarkPicker />} />}
          {PatientLab && <Route path="dev/paciente" element={<PatientLab />} />}
          {MediPolisLab && <Route path="dev/medipolis" element={<MediPolisLab />} />}
          {MascotGallery && <Route path="dev/mascota" element={<MascotGallery />} />}
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
