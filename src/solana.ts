import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, TransactionMessage } from '@solana/web3.js'
import bs58 from 'bs58'

export type HopUpdate = { index: number; signature: string; from: string; to: string; amount: number }

export function parseSecret(value: string): Keypair {
  const input = value.trim()
  if (!input) throw new Error('Enter Wallet A private key.')
  try {
    const bytes = input.startsWith('[') ? Uint8Array.from(JSON.parse(input)) : bs58.decode(input)
    if (bytes.length === 64) return Keypair.fromSecretKey(bytes)
    if (bytes.length === 32) return Keypair.fromSeed(bytes)
    throw new Error('Private key must contain 32 or 64 bytes.')
  } catch (error) {
    if (error instanceof Error && error.message.includes('must contain')) throw error
    throw new Error('Private key is not valid base58 or a JSON byte array.')
  }
}

async function feeFor(connection: Connection, payer: PublicKey, recipient: PublicKey, blockhash: string) {
  const message = new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: [SystemProgram.transfer({ fromPubkey: payer, toPubkey: recipient, lamports: 1 })] }).compileToLegacyMessage()
  const fee = await connection.getFeeForMessage(message, 'confirmed')
  if (fee.value == null) throw new Error('The RPC could not estimate transaction fees.')
  return fee.value
}

export async function executeRoute(args: {
  rpc: string; secret: string; destination: string; amountSol: number; hopCount: number; onUpdate: (hop: HopUpdate) => void
}) {
  const connection = new Connection(args.rpc, 'confirmed')
  const source = parseSecret(args.secret)
  const destination = new PublicKey(args.destination.trim())
  if (destination.equals(source.publicKey)) throw new Error('Wallet A and Wallet B must be different.')
  const amount = Math.round(args.amountSol * LAMPORTS_PER_SOL)
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Enter a valid SOL amount.')
  const intermediates = Array.from({ length: args.hopCount }, () => Keypair.generate())
  const route = [source, ...intermediates]
  const recipients = [...intermediates.map((key) => key.publicKey), destination]
  const { blockhash } = await connection.getLatestBlockhash('confirmed')
  const downstreamFees = await Promise.all(intermediates.map((key, i) => feeFor(connection, key.publicKey, recipients[i + 1], blockhash)))
  const fundingAmount = amount + downstreamFees.reduce((sum, fee) => sum + fee, 0)
  const sourceFee = await feeFor(connection, source.publicKey, recipients[0], blockhash)
  const balance = await connection.getBalance(source.publicKey, 'confirmed')
  if (balance < fundingAmount + sourceFee) throw new Error(`Insufficient balance. This route needs about ${((fundingAmount + sourceFee) / LAMPORTS_PER_SOL).toFixed(9)} SOL including fees.`)

  const signatures: string[] = []
  for (let i = 0; i < route.length; i += 1) {
    const sender = route[i]
    const recipient = recipients[i]
    const lamports = i === 0 ? fundingAmount : amount + downstreamFees.slice(i).reduce((sum, fee) => sum + fee, 0)
    const latest = await connection.getLatestBlockhash('confirmed')
    const transaction = new Transaction({ feePayer: sender.publicKey, recentBlockhash: latest.blockhash }).add(SystemProgram.transfer({ fromPubkey: sender.publicKey, toPubkey: recipient, lamports }))
    transaction.sign(sender)
    const signature = await connection.sendRawTransaction(transaction.serialize(), { maxRetries: 5 })
    await connection.confirmTransaction({ signature, ...latest }, 'confirmed')
    signatures.push(signature)
    args.onUpdate({ index: i, signature, from: sender.publicKey.toBase58(), to: recipient.toBase58(), amount: lamports / LAMPORTS_PER_SOL })
  }
  return { signatures, source: source.publicKey.toBase58(), destination: destination.toBase58() }
}
