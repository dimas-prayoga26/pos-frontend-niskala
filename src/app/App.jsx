import { BrowserRouter } from "react-router-dom";
import { ROUTER_BASENAME } from "../shared/lib/appBase";
import useRealtimeData from "./realtime/useRealtimeData";
import AppRoutes from "./router/AppRoutes";

function App() {
  useRealtimeData();

  return (
    <BrowserRouter basename={ROUTER_BASENAME}>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
