import { Panel } from './Panel.jsx'

// Both sides use the original 138 × 188 mm artwork. Keep the front, stock,
// pocket and curved flap on separate planes so the invitation can pass between.
export default function Envelope({ data, pose }) {
  const { x, y, z, size, turn, yaw, lid } = pose.sleeve
  const thickness = 12 - 10 * pose.empty
  const rim = thickness - 4
  const hinge = rim + .85 - (thickness + .65) * lid
  const transform = `translate3d(${x}px,${y}px,${z}px) rotateZ(${yaw}deg) rotateY(${turn}deg) scale3d(${size},${size},1)`
  return (
    <div className="env-3d" style={{ transform }}>
      <div className="envelope-front card-svg-host"><Panel name="envelope" data={data} /></div>
      <div className="envelope-lining" />
      {['left', 'head', 'foot'].map(edge =>
        <div key={edge} className={`paper-edge ${edge}`} style={{ '--thickness': `${thickness}px` }} />
      )}
      <div className="envelope-pocket" style={{ transform: `translateZ(${rim}px)` }}>
        <div className="envelope-pattern card-svg-host" aria-hidden="true">
          <Panel name="envBack" data={data} />
        </div>
        <div className="envelope-folds" />
        <div className="lid-shadow" style={{ opacity: (1 - lid) ** 3, transform: `scaleX(${1 - lid})` }} />
      </div>
      <div className="envelope-lid" style={{ transform: `translateZ(${hinge}px) rotateY(${lid * 180}deg)` }}>
        <div className="lid-outside card-svg-host">
          <Panel name="envBack" data={data} sideLid />
          <div className="lid-shade" style={{ opacity: Math.sin(lid * Math.PI) * .28 }} />
        </div>
        <div className="lid-inside" />
      </div>
    </div>
  )
}
