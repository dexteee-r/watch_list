import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { rise } from '../motion.js'
import { isPlainClick, useTravel } from '../navigation.js'
import { useAddShow } from '../useAddShow.js'

export default function DiscoverCard({ show, rank, inList, onAdd }) {
  const { openShow } = useTravel()
  const { add, text, disabled } = useAddShow(show.tvmaze_id, inList, onAdd)
  const preview = { name: show.name, poster: show.poster_url }

  return (
    <motion.article variants={rise} custom={rank} initial="hidden" animate="visible">
      <Link
        to={`/show/${show.tvmaze_id}`}
        state={{ preview }}
        onClick={(e) => {
          if (!isPlainClick(e)) return
          e.preventDefault()
          openShow(show.tvmaze_id, preview)
        }}
        className="group block"
      >
        <div data-poster={show.tvmaze_id} className="aspect-2/3 overflow-hidden bg-raised">
          <img
            src={show.poster_url}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-(--ample) ease-out group-hover:scale-104"
          />
        </div>
        <h2 className="pt-2.5 text-xl leading-tight font-medium">{show.name}</h2>
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="text-soft tabular-nums">{show.premiered?.slice(0, 4) ?? 'Date inconnue'}</p>
        <button
          type="button"
          onClick={add}
          disabled={disabled}
          aria-label={`${text} : ${show.name}`}
          className={`min-h-11 font-medium ${inList ? 'text-soft' : 'underline underline-offset-[5px]'}`}
        >
          {text}
        </button>
      </div>
    </motion.article>
  )
}
