import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { getMatchResult, seedDatabase } from './match-model'
import {
  createLocalMatchRepository,
  MATCH_STORAGE_KEY,
} from './match-repository'

afterEach(() => vi.useRealTimers())

function openRoute(route: string) {
  window.history.replaceState(null, '', `/#${route}`)
  render(<App />)
}

async function inviteMarina(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Criar um Match' }))
  await user.click(screen.getByRole('button', { name: 'Selecionar Marina' }))
  await user.click(screen.getByRole('button', { name: 'Enviar convite' }))
  await user.click(
    screen.getByRole('button', { name: 'Ver convite como Marina' }),
  )
}

describe('protótipo gastronômico', () => {
  it('navega de Comer Fora para a apresentação Match', async () => {
    const user = userEvent.setup()
    openRoute('comer-fora')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Comer Fora' }),
    ).toBeVisible()
    await user.click(
      screen.getByRole('link', { name: 'Experimentar iFood Match' }),
    )
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'iFood Match',
      }),
    ).toBeVisible()
    expect(
      screen.getByRole('link', { name: /Voltar para Comer Fora/ }),
    ).toHaveAttribute('href', '#comer-fora')
  })

  it('filtra nomes e categorias sem exigir acentos e oferece limpeza', async () => {
    const user = userEvent.setup()
    openRoute('buscar')
    const input = screen.getByRole('searchbox')
    await user.type(input, 'hamburguer')
    expect(
      screen.getByRole('button', { name: 'Ver Brasa & Pão' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Ver Nori Sushi' }),
    ).not.toBeInTheDocument()
    await user.clear(input)
    await user.type(input, 'restaurante inexistente')
    expect(screen.getByText('Nenhum restaurante por aqui')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(screen.getAllByRole('button', { name: /^Ver / })).toHaveLength(8)
  })

  it('combina categoria e preço no Comer Fora', async () => {
    const user = userEvent.setup()
    openRoute('comer-fora')
    await user.click(screen.getByRole('button', { name: 'Japonesa' }))
    expect(screen.getByRole('button', { name: 'Ver Nori Sushi' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Até R$ 80' }))
    expect(screen.getByText('Nenhum restaurante por aqui')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(
      screen.getAllByRole('button', { name: /^Ver (?!resultado$)/ }),
    ).toHaveLength(6)
  })

  it('mostra e remove favoritos no perfil', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(
      screen.getByRole('button', { name: 'Salvar Brasa & Pão nos favoritos' }),
    )
    await user.click(screen.getByRole('button', { name: 'Abrir perfil' }))
    const profile = screen.getByRole('dialog', { name: 'Seu perfil' })
    expect(
      within(profile).getByRole('button', { name: 'Ver Brasa & Pão' }),
    ).toBeVisible()
    await user.click(
      within(profile).getByRole('button', {
        name: 'Remover Brasa & Pão dos favoritos',
      }),
    )
    expect(
      within(profile).getByText('Guarde os lugares que você adora'),
    ).toBeVisible()
  })

  it('conclui uma reserva explicitamente simulada', async () => {
    const user = userEvent.setup()
    openRoute('comer-fora')
    await user.click(screen.getByRole('button', { name: 'Ver Casa Napoli' }))
    await user.click(screen.getByRole('button', { name: 'Reservar uma mesa' }))
    await user.selectOptions(screen.getByLabelText('Pessoas'), '4')
    await user.click(screen.getByRole('button', { name: 'Simular reserva' }))
    const confirmation = screen.getByRole('dialog', {
      name: 'Reserva simulada',
    })
    expect(within(confirmation).getByText('4 pessoas')).toBeVisible()
    expect(
      within(confirmation).getByText(/Nenhuma reserva foi enviada/),
    ).toBeVisible()
  })

  it('troca a localização fictícia e não oferece checkout', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /Você está em/ }))
    await user.click(
      screen.getByRole('button', { name: /Pinheiros, São Paulo/ }),
    )
    expect(
      screen.getByRole('button', { name: /Você está em.*Pinheiros/ }),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Ver Brasa & Pão' }))
    expect(
      screen.getByText(/Pedidos e pagamentos não estão disponíveis/),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /checkout|pagar|comprar/i }),
    ).not.toBeInTheDocument()
  })

  it('pula para o conteúdo sem sair do Comer Fora', async () => {
    const user = userEvent.setup()
    openRoute('comer-fora')
    await user.click(
      screen.getByRole('link', { name: 'Pular para o conteúdo' }),
    )
    expect(screen.getByRole('main')).toHaveFocus()
    expect(window.location.hash).toBe('#comer-fora')
  })

  it('devolve o foco ao botão que abriu o diálogo', async () => {
    const user = userEvent.setup()
    render(<App />)
    const opener = screen.getByRole('button', { name: 'Abrir perfil' })
    await user.click(opener)
    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('busca o outro perfil, impede autoconvite e limpa uma seleção invalidada', async () => {
    const user = userEvent.setup()
    openRoute('match')
    await user.click(screen.getByRole('button', { name: 'Criar um Match' }))
    expect(
      screen.getByRole('button', { name: 'Enviar convite' }),
    ).toBeDisabled()
    const search = screen.getByRole('searchbox', {
      name: 'Buscar pessoa por nome ou identificador',
    })
    await user.type(search, 'lucas@ifoodmatch.demo')
    expect(screen.getByText(/Nenhuma outra pessoa encontrada/)).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Selecionar Lucas' }),
    ).not.toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'MARINA@IFOODMATCH.DEMO')
    await user.click(screen.getByRole('button', { name: 'Selecionar Marina' }))
    expect(screen.getByRole('button', { name: 'Enviar convite' })).toBeEnabled()
    await user.type(search, 'inexistente')
    expect(
      screen.getByRole('button', { name: 'Enviar convite' }),
    ).toBeDisabled()
    await user.selectOptions(screen.getByLabelText('Perfil em uso'), 'marina')
    expect(search).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Selecionar Lucas' }))
    await user.click(screen.getByRole('button', { name: 'Enviar convite' }))
    expect(
      screen.getByRole('heading', { name: 'Convite enviado para Lucas!' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Aceitar convite' }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Ver convite como Lucas' }),
    )
    expect(
      screen.getByRole('heading', {
        name: 'Marina convidou você para um iFood Match!',
      }),
    ).toBeVisible()
  })

  it('entrega o convite na caixa de entrada simulada e aceita pelo e-mail', async () => {
    const user = userEvent.setup()
    openRoute('match')
    await inviteMarina(user)
    await user.click(
      screen.getByRole('button', {
        name: 'Caixa de entrada de Marina, 1 não lido',
      }),
    )
    const inbox = screen.getByRole('region', {
      name: 'Caixa de entrada simulada',
    })
    expect(inbox).toHaveTextContent('marina@ifoodmatch.demo')
    await user.click(
      within(inbox).getByRole('button', {
        name: 'Não lido: Lucas convidou você para um iFood Match!',
      }),
    )
    vi.useFakeTimers()
    await act(async () => {
      fireEvent.click(
        within(inbox).getByRole('button', { name: 'Aceitar convite' }),
      )
    })
    act(() => vi.advanceTimersByTime(5000))
    vi.useRealTimers()
    expect(
      screen.getByRole('img', {
        name: '92% de compatibilidade gastronômica simulada',
      }),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: /^Caixa de entrada de Marina, 1 não lido$/ }),
    ).toBeVisible()
  })

  it('aceita o convite, calcula recomendações e reutiliza favoritos e reservas', async () => {
    const user = userEvent.setup()
    openRoute('match')
    await inviteMarina(user)
    expect(
      screen.getByRole('heading', {
        name: 'Lucas convidou você para um iFood Match!',
      }),
    ).toBeVisible()
    vi.useFakeTimers()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Aceitar convite' }))
    })
    expect(
      screen.getByRole('heading', {
        name: 'Estamos analisando os gostos de vocês...',
      }),
    ).toBeVisible()
    act(() => vi.advanceTimersByTime(5000))
    vi.useRealTimers()
    expect(
      screen.getByRole('img', {
        name: '92% de compatibilidade gastronômica simulada',
      }),
    ).toBeVisible()
    expect(
      screen.getByText(/Uau, que combinação, hein\?!! .* Vamos marcar o rolê\?/),
    ).toBeVisible()
    for (const name of ['La Pasta', 'Casa Nordestina', 'Burger House']) {
      expect(screen.getByRole('button', { name: `Ver ${name}` })).toBeVisible()
    }
    expect(
      screen.getByText(/Lucas: 5\/5 e Marina: 5\/5 em Italiana/),
    ).toBeVisible()
    await user.click(
      screen.getByRole('button', { name: 'Salvar La Pasta nos favoritos' }),
    )
    await user.click(
      screen.getByRole('link', { name: 'Explorar mais restaurantes' }),
    )
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(
      screen.getAllByRole('button', { name: /^Ver (?!resultado$)/ }),
    ).toHaveLength(6)
    await user.click(screen.getByRole('button', { name: 'Abrir perfil' }))
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Ver La Pasta',
      }),
    ).toBeVisible()
    await user.selectOptions(
      screen.getByLabelText('Trocar perfil de demonstração'),
      'lucas',
    )
    expect(
      within(screen.getByRole('dialog')).queryByRole('button', {
        name: 'Ver La Pasta',
      }),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    await user.click(
      screen.getByRole('link', { name: 'Experimentar iFood Match' }),
    )
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(
      screen.getByRole('img', {
        name: '92% de compatibilidade gastronômica simulada',
      }),
    ).toBeVisible()
    await user.click(
      screen.getByRole('button', {
        name: 'Fazer uma reserva em Casa Nordestina',
      }),
    )
    expect(screen.getByRole('dialog')).toHaveTextContent('Casa Nordestina')
    await user.click(screen.getByRole('button', { name: 'Simular reserva' }))
    expect(
      screen.getByRole('dialog', { name: 'Reserva simulada' }),
    ).toHaveTextContent('Nenhuma reserva foi enviada')
  })

  it('recusa e persiste rejected sem gerar um resultado atrasado', async () => {
    const user = userEvent.setup()
    openRoute('match')
    await inviteMarina(user)
    vi.useFakeTimers()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Recusar convite' }))
    })
    act(() => vi.advanceTimersByTime(5000))
    expect(
      screen.getByRole('heading', { name: 'Convite recusado' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('img', {
        name: /compatibilidade gastronômica simulada/,
      }),
    ).not.toBeInTheDocument()
    vi.useRealTimers()
    await user.selectOptions(screen.getByLabelText('Perfil em uso'), 'lucas')
    expect(screen.getByText(/Marina recusou o convite de Lucas/)).toBeVisible()
    expect(
      JSON.parse(window.localStorage.getItem(MATCH_STORAGE_KEY)!).invites[0]
        .status,
    ).toBe('rejected')
    await user.click(screen.getByRole('button', { name: 'Criar outro Match' }))
    expect(
      screen.getByRole('button', { name: 'Enviar convite' }),
    ).toBeDisabled()
  })

  it('deriva a compatibilidade e as recomendações das preferências em vez de um valor fixo', () => {
    const database = seedDatabase()
    database.preferences.find(
      (p) => p.userId === 'lucas' && p.category === 'Italiana',
    )!.rating = 1
    const result = getMatchResult('lucas', 'marina', database)
    expect(result.compatibility).toBe(75)
    expect(
      result.recommendations.map(
        (r) =>
          database.restaurants.find(
            (restaurant) => restaurant.id === r.restaurantId,
          )!.name,
      ),
    ).toEqual(['Casa Nordestina', 'Burger House'])
  })
  it('restaura o mesmo resultado salvo para os dois perfis', async () => {
    const repository = createLocalMatchRepository()
    const invitation = await repository.sendInvite('lucas', 'marina')
    await repository.respond(invitation.id, 'marina', 'accepted')
    const user = userEvent.setup()
    openRoute('match')
    expect(
      screen.getByRole('img', {
        name: '92% de compatibilidade gastronômica simulada',
      }),
    ).toBeVisible()
    await user.selectOptions(screen.getByLabelText('Perfil em uso'), 'marina')
    expect(
      screen.getByRole('img', {
        name: '92% de compatibilidade gastronômica simulada',
      }),
    ).toBeVisible()
    expect(repository.getSnapshot().data?.matches).toHaveLength(1)
  })

  it('abre o link do e-mail com carregamento antes do resultado', async () => {
    const repository = createLocalMatchRepository()
    const invitation = await repository.sendInvite('lucas', 'marina')
    await repository.respond(invitation.id, 'marina', 'accepted')
    window.history.replaceState(
      null,
      '',
      `/?as=marina&invite=${invitation.id}#match`,
    )
    vi.useFakeTimers()
    render(<App />)
    expect(window.location.search).toBe('')
    expect(screen.getByLabelText('Perfil em uso')).toHaveValue('marina')
    expect(
      screen.getByRole('heading', {
        name: 'Estamos analisando os gostos de vocês...',
      }),
    ).toBeVisible()
    act(() => vi.advanceTimersByTime(2900))
    expect(
      screen.queryByRole('img', {
        name: '92% de compatibilidade gastronômica simulada',
      }),
    ).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(2100))
    expect(
      screen.getByRole('img', {
        name: '92% de compatibilidade gastronômica simulada',
      }),
    ).toBeVisible()
  })

  it('mostra carregamento para quem enviou quando o outro aceita', async () => {
    const peer = createLocalMatchRepository()
    const invitation = await peer.sendInvite('lucas', 'marina')
    openRoute('match')
    vi.useFakeTimers()
    await act(async () => {
      await peer.respond(invitation.id, 'marina', 'accepted')
    })
    expect(
      screen.getByRole('heading', {
        name: 'Marina aceitou! Analisando os gostos de vocês...',
      }),
    ).toBeVisible()
    act(() => vi.advanceTimersByTime(5000))
    expect(
      screen.getByRole('img', {
        name: '92% de compatibilidade gastronômica simulada',
      }),
    ).toBeVisible()
  })

  it('recebe notificações e atualizações automáticas fora da página Match', async () => {
    const user = userEvent.setup()
    openRoute('inicio')
    await user.click(screen.getByRole('button', { name: 'Abrir perfil' }))
    await user.selectOptions(
      screen.getByLabelText('Trocar perfil de demonstração'),
      'marina',
    )
    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    const peer = createLocalMatchRepository()
    let id = ''
    await act(async () => {
      id = (await peer.sendInvite('lucas', 'marina')).id
    })
    expect(
      screen.getByRole('status', { name: 'Notificações iFood Match' }),
    ).toHaveTextContent('Lucas enviou um convite')
    expect(window.location.hash).toBe('#inicio')
    await user.click(screen.getByRole('button', { name: 'Ver convite' }))
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(
      screen.getByRole('heading', {
        name: 'Lucas convidou você para um iFood Match!',
      }),
    ).toBeVisible()
    await act(async () => {
      await peer.respond(id, 'marina', 'accepted')
    })
    expect(
      screen.getByRole('img', {
        name: '92% de compatibilidade gastronômica simulada',
      }),
    ).toBeVisible()
  })
})
