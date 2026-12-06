import { Link, useRouteError } from 'react-router-dom';
export function RouteError({notFound=false}:{notFound?:boolean}) {
  const error=useRouteError();
  return <main className="route-error"><div className="state-icon error">{notFound?'404':'!'}</div><h1>{notFound?'Page not found':'This page could not be opened'}</h1><p>{notFound?'The address may have changed, or the page does not exist.':error instanceof Error?error.message:'An unexpected navigation error occurred.'}</p><Link className="button button-primary" to="/dashboard">Return to overview</Link></main>;
}
