import LiveTeam from '../components/LiveTeam';
import { PageHeader } from '../components/ui';

/** Full-page live map: everyone on duty now, with today's route for whoever is tapped. */
export default function LiveMap() {
  return (
    <>
      <PageHeader title="Live map" back="/" />
      <p className="small muted -mt-1 mb-3">
        Locations update about once a minute while staff keep FieldTrack open. Tap a name to see today&apos;s route.
      </p>
      <LiveTeam />
    </>
  );
}
