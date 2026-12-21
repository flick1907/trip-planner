import { Navigate, Route, Routes } from 'react-router';
import { AppShell } from './pages/AppShell';
import { LoginPage, SignupPage } from './pages/AuthPages';
import { CreateTripPage } from './pages/CreateTripPage';
import { DecisionsPage } from './pages/DecisionsPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { ExplorePage } from './pages/ExplorePage';
import { ItineraryPage } from './pages/ItineraryPage';
import { JoinPage } from './pages/JoinPage';
import { Landing } from './pages/Landing';
import { MoneyPage } from './pages/MoneyPage';
import { TripMapPage } from './pages/TripMapPage';
import { FinalItineraryPage } from './pages/FinalItineraryPage';
import { MembersPage } from './pages/MembersPage';
import { GuestOnly, ProtectedRoute } from './pages/ProtectedRoute';
import { TripLayout } from './pages/TripLayout';
import { TripOverview } from './pages/TripOverview';
import { TripsPage } from './pages/TripsPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/join/:token" element={<JoinPage />} />
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/trips" element={<TripsPage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/trips/new" element={<CreateTripPage />} />
          <Route path="/trips/:tripId" element={<TripLayout />}>
            <Route index element={<Navigate to="overview" replace />} />
            <Route path="overview" element={<TripOverview />} />
            <Route path="decisions" element={<DecisionsPage />} />
            <Route path="itinerary" element={<ItineraryPage />} />
            <Route path="discover" element={<DiscoverPage />} />
            <Route path="map" element={<TripMapPage />} />
            <Route path="money" element={<MoneyPage />} />
            <Route path="final" element={<FinalItineraryPage />} />
            <Route path="members" element={<MembersPage />} />
          </Route>
        </Route>
      </Route>
      <Route
        path="*"
        element={
          <main className="p-8">
            <h1>Page not found</h1>
          </main>
        }
      />
    </Routes>
  );
}
