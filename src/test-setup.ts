import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '')
}
HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open')
}
window.scrollTo = vi.fn()

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
  window.localStorage.removeItem('ifood-match-demo-v1')
})
