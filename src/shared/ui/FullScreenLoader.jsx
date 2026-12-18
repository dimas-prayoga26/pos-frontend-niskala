import React from 'react'

// message: a short line under the spinner (e.g. while reconnecting).
const FullScreenLoader = ({ message }) => {
  return (
    <div className='fullscreen-loader' role='status'>
        <div className='flex flex-col items-center gap-4'>
          <div className='spinner'></div>
          {message && <p className='text-sm text-[#ababab]'>{message}</p>}
        </div>
    </div>
  )
}

export default FullScreenLoader
