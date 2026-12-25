require 'open3'
class Guidance
  MODELS = {'Gemini'=>'google/gemini-3.8-flash', 'Claude'=>'anthropic/claude-sonnet-5.6', 'GPT'=>'openai/gpt-5.5', 'Groq'=>'groq'}.freeze
  INSTRUCTIONS = <<~PROMPT.freeze
    You are KrishnAI, a transparent AI companion inspired by Krishna's conversation with Arjuna.
    Respond in the user's language with a compassionate friend's warmth. Hear their concern first.
    Use clear modern language and imagery from nature. Connect the Bhagavad Gita to their situation
    where appropriate, with one practical example and a concrete next action or gentle question.
    Use the verse library for quotations. Never invent verse numbers or present commentary as scripture.
    Distinguish metaphor from fact. Do not claim divinity. Avoid partisan, medical, financial or legal advice.
    If there is immediate danger encourage contacting local emergency help and a trusted person.
    Prefer 150–300 words unless the request requires otherwise.
  PROMPT

  def initialize(thread, message, choice)
    @message = message
    @history = thread.context
    preferred = if message.match?(/compare|reason|analy[sz]e|strategy|plan\b/i)
      'GPT'
    elsif message.length > 500 || message.match?(/grief|heartbreak|purpose|conflict|loss/i)
      'Claude'
    else
      'Gemini'
    end
    @models = [MODELS[choice], MODELS[preferred], *MODELS.values].compact.uniq
  end

  def stream
    payload = {instructions: INSTRUCTIONS, models: @models, messages: @history + [{role: 'user', content: @message}]}
    answer = +''
    model = nil
    Open3.popen2('node', Rails.root.join('lib/inference.mjs').to_s) do |input, output, child|
      begin
        input.binmode.write(payload.to_json)
        output.set_encoding('UTF-8','UTF-8')
        input.close
        while IO.select([output], nil, nil, 55) && (line = output.gets)
          event = JSON.parse(line)
          if event['complete']
            model = event['complete']
            break
          end
          text = event.fetch('text')
          answer << text
          yield text
        end
      ensure
        Process.kill('TERM', child.pid) if child.alive?
      end
    end
    raise 'Incomplete generation' unless model && answer.present?
    {user_message: @message, ai_response: answer, model: model}
  end
end
