import { render } from 'preact'
import '@fontsource/caveat-brush/latin-400.css'
import '@fontsource-variable/figtree/wght.css'
import './styles.css'
import { App } from './app.tsx'

render(<App />, document.getElementById('app')!)
