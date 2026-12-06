import type { ReactNode } from 'react'
import type { PropertyType } from '@/studio/model/types'
import type { ChallengeMode } from '@/studio/sim/challenges'
import type { Difficulty, LayoutIntent } from '@/studio/sim/generator'

import { useState } from 'react'
import {
    CheckCircle2,
    CircleHelp,
    Flag,
    Lightbulb,
    LogOut,
    Play,
    RotateCcw,
    Send,
    Shuffle,
    Wand2
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useStudio } from '@/studio/store/studio'
import { analyseProject } from '@/studio/vastu/engine'
import { CHALLENGES, evaluateChallenge, getChallenge, markedLabel } from '@/studio/sim/challenges'
import { describeIntent } from '@/studio/sim/generator'
import { newSeed } from '@/studio/sim/rng'
import { answerQuiz, exitChallenge, finishChallenge, generateLayout, giveHint, nextQuestion, restartChallenge, startChallenge, submitMarks } from '@/studio/sim/simActions'
import { TEMPLATE_LIST } from '@/studio/sim/templates'
import { Badge, Button, Field, NumberInput, Section, Select, ToggleRow } from '@/studio/ui/primitives'

const DIFFICULTIES: Array<{ value: Difficulty, label: string }> = [
    { value: 'beginner', label: 'Beginner (2 to 3 issues)' },
    { value: 'intermediate', label: 'Intermediate (5 to 8)' },
    { value: 'advanced', label: 'Advanced (8 to 11)' },
    { value: 'expert', label: 'Expert (10 or more)' }
]

const ActiveChallenge = (): ReactNode => {
    const simulation = useStudio(state => state.simulation)!
    const project = useStudio(state => state.project)
    const [hint, setHint] = useState<string | null>(null)
    const analysis = analyseProject(project)
    const status = evaluateChallenge(simulation, project, analysis)
    const info = getChallenge(simulation.mode)
    const quiz = simulation.quiz
    const question = quiz?.questions[quiz.index]
    const answered = question ? quiz?.answers.find(answer => answer.id === question.id) : undefined

    return (
        <Section title={info.title} actions={<Badge tone={status.complete ? 'success' : 'accent'}>{status.complete ? 'Complete' : simulation.difficulty}</Badge>}>
            <div className='flex flex-col gap-3'>
                <p className='text-[12px] leading-snug text-[#e3dacb]'>{info.goal}</p>
                <p className='text-[11px] leading-snug text-[#8d867a]'>{info.instructions}</p>

                <div className='rounded-md bg-black/25 p-2.5'>
                    <div className='flex items-baseline justify-between'>
                        <span className='text-[13px] font-semibold text-[#efe6d4]'>{status.headline}</span>
                        <span className='font-mono text-[12px] text-[#f3c47a]'>{status.score} pts</span>
                    </div>
                    {!info.usesQuiz && !info.usesMarks && simulation.mode !== 'place-remedy' && simulation.mode !== 'room-allocation' && simulation.mode !== 'create-layout' && (
                        <div className='mt-2 grid grid-cols-3 gap-1.5 text-center'>
                            <div className='rounded bg-[#4caf7a]/12 py-1'>
                                <div className='text-[14px] font-semibold text-[#8fdcb0]'>{status.resolved}</div>
                                <div className='text-[9.5px] text-[#8d867a]'>resolved</div>
                            </div>
                            <div className='rounded bg-[#e3b341]/12 py-1'>
                                <div className='text-[14px] font-semibold text-[#f2cd6e]'>{status.remaining}</div>
                                <div className='text-[9.5px] text-[#8d867a]'>remaining</div>
                            </div>
                            <div className='rounded bg-[#d9574a]/12 py-1'>
                                <div className='text-[14px] font-semibold text-[#ff9d8f]'>{status.introduced}</div>
                                <div className='text-[9.5px] text-[#8d867a]'>introduced</div>
                            </div>
                        </div>
                    )}
                    {status.lines.map(line => <p key={line} className='mt-2 text-[11px] leading-snug text-[#bdb4a5]'>{line}</p>)}
                    <div className='mt-2 flex justify-between text-[10.5px] text-[#8d867a]'>
                        <span>Moves: {simulation.moves}{simulation.maxMoves ? ` of ${simulation.maxMoves}` : ''}</span>
                        <span>Hints: {simulation.hintsUsed}</span>
                        <span>Seed {simulation.seed}</span>
                    </div>
                </div>

                {quiz && question && (
                    <div className='rounded-md bg-black/25 p-2.5'>
                        <p className='text-[12px] font-medium leading-snug text-[#efe6d4]'>{question.prompt}</p>
                        <div className='mt-2 grid grid-cols-2 gap-1.5'>
                            {question.options.map(option => {
                                const chosen = answered?.chosen === option
                                const correct = answered && option === question.answer
                                return (
                                    <button
                                        key={option}
                                        type='button'
                                        disabled={Boolean(answered)}
                                        onClick={() => answerQuiz(option)}
                                        className={cn('rounded-md px-2 py-1.5 text-left text-[11.5px] ring-1 transition-colors', correct ? 'bg-[#4caf7a]/20 text-[#8fdcb0] ring-[#4caf7a]/50' : chosen ? 'bg-[#d9574a]/20 text-[#ff9d8f] ring-[#d9574a]/50' : 'text-[#e3dacb] ring-white/10 hover:bg-white/6')}
                                    >
                                        {option}
                                    </button>
                                )
                            })}
                        </div>
                        {answered && (
                            <div className='mt-2 flex flex-col gap-2'>
                                <p className='text-[11px] leading-snug text-[#bdb4a5]'>{answered.correct ? 'Correct. ' : `The answer is ${question.answer}. `}{question.explanation}</p>
                                <Button size='sm' variant='primary' onClick={nextQuestion} disabled={simulation.completed}>{quiz.index + 1 >= quiz.questions.length ? 'See result' : 'Next question'}</Button>
                            </div>
                        )}
                    </div>
                )}

                {info.usesMarks && !simulation.submitted && (
                    <div className='flex flex-col gap-2'>
                        <p className='text-[11px] text-[#a8a093]'>{simulation.marked.length ? `Marked: ${simulation.marked.map(item => markedLabel(project, item)).join(', ')}` : 'Nothing marked yet. Click items on the plan or in 3D.'}</p>
                        <Button size='sm' variant='primary' onClick={submitMarks} disabled={!simulation.marked.length}><Send className='size-3.5' />Submit answer</Button>
                    </div>
                )}

                {hint && <p className='rounded-md bg-[#e0a043]/10 p-2 text-[11px] leading-snug text-[#f3d7a8]'>{hint}</p>}

                <div className='flex flex-wrap gap-1.5'>
                    {!info.usesQuiz && !simulation.completed && <Button size='sm' onClick={() => setHint(giveHint())}><Lightbulb className='size-3.5' />Hint</Button>}
                    {!info.usesQuiz && !info.usesMarks && <Button size='sm' onClick={() => finishChallenge()}><Flag className='size-3.5' />{simulation.mode === 'restoration' || simulation.mode === 'correct-house' || simulation.mode === 'minimal' ? 'Finish and compare' : 'Finish'}</Button>}
                    <Button size='sm' variant='ghost' onClick={restartChallenge}><RotateCcw className='size-3.5' />Restart</Button>
                    <Button size='sm' variant='ghost' onClick={exitChallenge}><LogOut className='size-3.5' />Exit</Button>
                </div>

                {status.complete && (
                    <p className='flex items-center gap-2 rounded-md bg-[#4caf7a]/12 p-2 text-[11.5px] text-[#8fdcb0]'>
                        <CheckCircle2 className='size-4 shrink-0' />
                        Challenge complete. The result is saved in this design's simulation history.
                    </p>
                )}
            </div>
        </Section>
    )
}

export const SimulatorPanel = (): ReactNode => {
    const simulation = useStudio(state => state.simulation)
    const history = useStudio(state => state.project.simulationHistory)
    const [mode, setMode] = useState<ChallengeMode>('correct-house')
    const [template, setTemplate] = useState<Exclude<PropertyType, 'custom'>>('2bhk')
    const [difficulty, setDifficulty] = useState<Difficulty>('beginner')
    const [seed, setSeed] = useState<number>(() => newSeed())
    const [intent, setIntent] = useState<LayoutIntent>('doshas')
    const [genTemplate, setGenTemplate] = useState<Exclude<PropertyType, 'custom'>>('3bhk')
    const [furnish, setFurnish] = useState(true)

    return (
        <div>
            {simulation && <ActiveChallenge />}

            <Section title='Start a challenge' defaultOpen={!simulation}>
                <div className='flex flex-col gap-2.5'>
                    <div className='flex flex-col gap-1'>
                        {CHALLENGES.map(challenge => (
                            <button
                                key={challenge.id}
                                type='button'
                                onClick={() => setMode(challenge.id)}
                                className={cn('rounded-md px-2.5 py-1.5 text-left ring-1 transition-colors', mode === challenge.id ? 'bg-[#e0a043]/12 ring-[#e0a043]/40' : 'ring-transparent hover:bg-white/5')}
                                aria-pressed={mode === challenge.id}
                            >
                                <span className={cn('block text-[12px] font-medium', mode === challenge.id ? 'text-[#f3c47a]' : 'text-[#e3dacb]')}>{challenge.title}</span>
                                <span className='block text-[10.5px] leading-snug text-[#8d867a]'>{challenge.goal}</span>
                            </button>
                        ))}
                    </div>
                    {mode !== 'create-layout' && (
                        <Field label='Property'>
                            <Select ariaLabel='Property template' value={template} onChange={setTemplate} options={TEMPLATE_LIST.map(entry => ({ value: entry.id, label: entry.label }))} />
                        </Field>
                    )}
                    <Field label='Difficulty'>
                        <Select ariaLabel='Difficulty' value={difficulty} onChange={setDifficulty} options={DIFFICULTIES} />
                    </Field>
                    <Field label='Scenario number' hint='The same number always rebuilds the same scenario.'>
                        <div className='flex gap-1.5'>
                            <NumberInput value={seed} min={1} max={999999} decimals={0} onCommit={value => setSeed(Math.round(value))} ariaLabel='Scenario number' className='flex-1' />
                            <Button size='sm' variant='ghost' onClick={() => setSeed(newSeed())} aria-label='New random scenario number'><Shuffle className='size-3.5' /></Button>
                        </div>
                    </Field>
                    <Button
                        size='md'
                        variant='primary'
                        onClick={() => {
                            startChallenge({ mode, template, difficulty, seed })
                            setSeed(newSeed())
                        }}
                    >
                        <Play className='size-4' />
                        Generate and start
                    </Button>
                    <p className='text-[10.5px] leading-snug text-[#8d867a]'>Scenarios are built from validated templates: real walls, rooms, doors and furniture you can edit. The current design is replaced, so save it first if you need it.</p>
                </div>
            </Section>

            <Section title='Random chart generator' defaultOpen={false}>
                <div className='flex flex-col gap-2.5'>
                    <Field label='Property'>
                        <Select ariaLabel='Generator property template' value={genTemplate} onChange={setGenTemplate} options={TEMPLATE_LIST.map(entry => ({ value: entry.id, label: entry.label }))} />
                    </Field>
                    <Field label='Layout'>
                        <Select ariaLabel='Layout intent' value={intent} onChange={setIntent} options={(['normal', 'vastu', 'doshas', 'remedies', 'challenge'] as LayoutIntent[]).map(value => ({ value, label: describeIntent(value) }))} />
                    </Field>
                    <ToggleRow label='Furnish the rooms' checked={furnish} onChange={setFurnish} />
                    <div className='flex gap-1.5'>
                        <Button size='sm' variant='primary' className='flex-1' onClick={() => generateLayout({ template: genTemplate, intent, difficulty, furnish })}><Wand2 className='size-3.5' />Generate</Button>
                        <Button size='sm' onClick={() => useStudio.getState().openDialog({ type: 'generator' })}>More options</Button>
                    </div>
                </div>
            </Section>

            <Section title='History' defaultOpen={false} actions={<Badge>{history.length}</Badge>}>
                {!history.length && <p className='text-[11px] text-[#8d867a]'>Completed challenges in this design appear here.</p>}
                <ul className='flex flex-col gap-1.5'>
                    {[...history].reverse().slice(0, 20).map(record => (
                        <li key={record.id} className='rounded-md bg-black/20 px-2 py-1.5 text-[11px]'>
                            <div className='flex justify-between text-[#e3dacb]'>
                                <span>{getChallenge(record.mode).title}</span>
                                <span className={record.completed ? 'text-[#8fdcb0]' : 'text-[#f2cd6e]'}>{record.completed ? 'Complete' : 'Partial'}</span>
                            </div>
                            <div className='text-[10.5px] text-[#8d867a]'>
                                {record.difficulty}, {record.resolved} of {record.initialFindings} resolved, {record.moves} moves, {record.hintsUsed} hints
                            </div>
                        </li>
                    ))}
                </ul>
            </Section>

            <div className='flex items-start gap-2 px-3 py-3 text-[10.5px] leading-snug text-[#7d766b]'>
                <CircleHelp className='mt-0.5 size-3.5 shrink-0' />
                Scores count resolved findings from the selected rule set with small penalties for hints and new issues. They teach the rule set; they do not grade a real home.
            </div>
        </div>
    )
}
