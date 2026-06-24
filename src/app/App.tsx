import { RouterProvider } from 'react-router';
import { router } from './routes';

export default function App() {
  // Application Entrypoint - Trigger full reload
  return <RouterProvider router={router} />;
}
