import torch
from transformers import AutoTokenizer, AutoModelForCausalLM, pipeline
from peft import PeftModel

base_model_id = "TinyLlama/TinyLlama-1.1B-Chat-v1.0"
adapter_model_id = "SSP06/tinyllama-expense-adapter"


def load_model():
    cuda_available = torch.cuda.is_available()
    device = "cuda" if cuda_available else "cpu"
    dtype = torch.float16 if cuda_available else torch.float32
    device_map = "cuda:0" if cuda_available else "cpu"

    print(f"Device: {device.upper()} {'(' + torch.cuda.get_device_name(0) + ')' if cuda_available else '(no GPU detected)'}")

    try:
        print("Loading tokenizer...")
        tokenizer = AutoTokenizer.from_pretrained(base_model_id)

        print(f"Loading base model on {device.upper()}...")
        base_model = AutoModelForCausalLM.from_pretrained(
            base_model_id,
            device_map=device_map,
            torch_dtype=dtype,
            low_cpu_mem_usage=True,
        )

        print("Loading PEFT adapter...")
        model = PeftModel.from_pretrained(
            base_model,
            adapter_model_id,
        )

        model.eval()

        print("Creating pipeline...")
        pipe = pipeline(
            "text-generation",
            model=model,
            tokenizer=tokenizer,
            device_map=device_map,
        )

        print(f"Model loaded successfully on {device.upper()}!")
        return pipe

    except Exception as e:
        print(f"Error loading model: {e}")
        raise
