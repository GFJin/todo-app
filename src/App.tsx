import { useState } from 'react'

const tabs = ['할 일', '약', '설정'] as const

export default function App() {
  const [tab, setTab] = useState<(typeof tabs)[number]>('할 일')
  return <div className="shell">
    <header className="masthead"><span>하루 관리</span><h1>{tab}</h1></header>
    <main />
    <nav aria-label="주 메뉴">{tabs.map(item =>
      <button key={item} aria-current={item === tab ? 'page' : undefined} onClick={() => setTab(item)}>{item}</button>
    )}</nav>
  </div>
}
