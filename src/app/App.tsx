/* Censor by Mimi source guide: React administrator dashboard source */
import { RouterProvider } from 'react-router-dom';
import { router } from './router';
/** Reusable dashboard component App; composes shared state/services with the dashboard UI for its feature area. */
export function App() { return <RouterProvider router={router}/>; }
